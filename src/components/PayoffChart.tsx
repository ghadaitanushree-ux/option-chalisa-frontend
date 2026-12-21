import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Clock, Minus, Pencil, Plus, RotateCcw } from 'lucide-react';
import {
  ExpiryOption,
  OptionChainRow,
  PayoffChartPoint,
  StrategyLeg,
  StrategyMetrics,
} from '../types/options';
import {
  MARKET_CLOSE_MINUTES_IST,
  MARKET_OPEN_MINUTES_IST,
  buildPayoffSeries,
  computeExpiryPnlAtSpot,
  computeTargetPnlAtSpot,
  floorToMinuteMs,
  formatDurationRemaining,
  formatIstDateTimeSummary,
  formatIstTime12h,
  getIstComponents,
  istDateTimeToEpochMs,
  resolveNearestExpiryTimestampMs,
} from '../utils/strategyMath';
import { formatNiftyPrice, formatSignedINR } from '../utils/formatters';

interface PayoffChartProps {
  symbol?: string;
  legs: StrategyLeg[];
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  spot: number;
  expiry: ExpiryOption;
  metrics: StrategyMetrics;
  onEditInChain?: () => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    dataKey?: string;
    payload?: PayoffChartPoint;
  }>;
  spot: number;
  symbolLabel: string;
}

const PayoffTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  spot,
  symbolLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const pctMove = spot > 0 ? ((point.spot - spot) / spot) * 100 : 0;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5">
        <span className="text-slate-500">{symbolLabel} at</span>
        <span className="font-mono font-bold text-slate-900">
          {point.spot.toLocaleString('en-IN')}{' '}
          <span className="text-[11px] font-normal text-slate-500">
            ({pctMove >= 0 ? '+' : ''}
            {pctMove.toFixed(2)}%)
          </span>
        </span>
      </div>
      <div className="mt-1.5 space-y-1 font-mono">
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-slate-600">Expiry Payoff</span>
          <span
            className={`font-semibold ${
              point.expiryPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatSignedINR(point.expiryPnl, 2)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-blue-600">Projected Profit</span>
          <span
            className={`font-semibold ${
              point.targetPnl >= 0 ? 'text-blue-600' : 'text-rose-600'
            }`}
          >
            {formatSignedINR(point.targetPnl, 2)}
          </span>
        </div>
      </div>
    </div>
  );
};

interface BreakevenLayout {
  be: number;
  label: string;
  tier: number;
  dx: number;
  anchor: 'start' | 'middle' | 'end';
}

interface TimeSlotOption {
  key: string;
  label: string;
  ms: number;
}

const CHART_MARGIN_TOP = 52;
const CHART_MARGIN_RIGHT = 24;
const CHART_MARGIN_LEFT = 10;
const Y_AXIS_WIDTH = 62;

export const PayoffChart: React.FC<PayoffChartProps> = ({
  symbol,
  legs,
  chain,
  expiries,
  spot,
  expiry,
  metrics,
  onEditInChain,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => floorToMinuteMs(Date.now()));
  const [targetTimestampMs, setTargetTimestampMs] = useState<number | null>(null);
  const [targetSpotOverride, setTargetSpotOverride] = useState<number | null>(null);
  const [spotInputText, setSpotInputText] = useState<string>('');
  const [ivShift, setIvShift] = useState<number>(0);
  const [rangePercent, setRangePercent] = useState<number>(5);

  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(720);

  const activeLegs = useMemo(() => legs.filter((l) => l.enabled), [legs]);
  const symbolLabel = useMemo(
    () => (symbol || activeLegs[0]?.symbol || 'NIFTY').trim().toUpperCase(),
    [symbol, activeLegs]
  );

  // Keep live wall-clock reference synced to the minute
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(floorToMinuteMs(Date.now()));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Reset simulated target spot when switching underlying symbol
  useEffect(() => {
    setTargetSpotOverride(null);
    setSpotInputText('');
  }, [symbolLabel]);

  // Reset simulated time when switching active expiry tab
  useEffect(() => {
    setTargetTimestampMs(null);
  }, [expiry.id]);

  // Observe chart width for pixel-accurate BE staggering & floating badge clamping
  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setChartWidth(w);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const nearestExpiryMs = useMemo(
    () => resolveNearestExpiryTimestampMs(activeLegs, expiry, expiries, nowMs),
    [activeLegs, expiry, expiries, nowMs]
  );

  const minMs = nowMs;
  const maxMs = nearestExpiryMs;
  const canSimulateTime = maxMs > minMs;

  const clampedTargetMs = useMemo(() => {
    if (!canSimulateTime) return maxMs;
    const raw = targetTimestampMs ?? minMs;
    return Math.min(Math.max(raw, minMs), maxMs);
  }, [canSimulateTime, targetTimestampMs, minMs, maxMs]);

  const nowIst = useMemo(() => getIstComponents(minMs), [minMs]);
  const expiryIst = useMemo(() => getIstComponents(maxMs), [maxMs]);
  const selectedIst = useMemo(
    () => getIstComponents(clampedTargetMs),
    [clampedTargetMs]
  );

  const isZeroDte = nowIst.isoDate === expiryIst.isoDate;
  const sliderStepMinutes = isZeroDte ? 5 : 15;
  const totalMinutesSpan = canSimulateTime
    ? Math.max(Math.round((maxMs - minMs) / 60_000), 0)
    : 0;
  const elapsedMinutes = canSimulateTime
    ? Math.min(
        Math.max(Math.round((clampedTargetMs - minMs) / 60_000), 0),
        totalMinutesSpan
      )
    : 0;
  const minutesRemaining = Math.max((maxMs - clampedTargetMs) / 60_000, 0);

  const isAtNow = !canSimulateTime || targetTimestampMs === null || elapsedMinutes <= 0;
  const isAtExpiry = !canSimulateTime || minutesRemaining <= 0;

  const sliderMax = canSimulateTime
    ? Math.max(
        Math.ceil(totalMinutesSpan / sliderStepMinutes) * sliderStepMinutes,
        sliderStepMinutes
      )
    : 5;
  const sliderValue = !canSimulateTime
    ? 5
    : isAtExpiry
    ? sliderMax
    : Math.min(
        Math.round(elapsedMinutes / sliderStepMinutes) * sliderStepMinutes,
        sliderMax
      );

  const spotStep = useMemo(() => {
    if (chain.length >= 2) {
      const diff = Math.abs(chain[1].strike - chain[0].strike);
      if (diff > 0 && Number.isFinite(diff)) return diff;
    }
    if (spot >= 40000) return 100;
    if (spot >= 10000) return 50;
    if (spot >= 2000) return 25;
    if (spot >= 500) return 10;
    return 5;
  }, [chain, spot]);

  const effectiveTargetSpot = useMemo(() => {
    if (
      targetSpotOverride !== null &&
      Number.isFinite(targetSpotOverride) &&
      targetSpotOverride > 0
    ) {
      return Number(targetSpotOverride.toFixed(2));
    }
    return spot;
  }, [targetSpotOverride, spot]);

  const isTargetSpotModified =
    targetSpotOverride !== null && Math.abs(effectiveTargetSpot - spot) >= 0.25;

  // Keep displayed input synced with slider / button changes when not actively typing invalid text
  const displayedSpotInput =
    spotInputText !== ''
      ? spotInputText
      : Number.isInteger(effectiveTargetSpot)
      ? String(effectiveTargetSpot)
      : effectiveTargetSpot.toFixed(2);

  const series = useMemo(
    () =>
      buildPayoffSeries(
        activeLegs,
        chain,
        spot,
        0,
        expiry.daysToExpiry,
        ivShift,
        rangePercent,
        expiries,
        metrics.breakevens,
        clampedTargetMs,
        minMs,
        effectiveTargetSpot
      ),
    [
      activeLegs,
      chain,
      spot,
      expiry.daysToExpiry,
      ivShift,
      rangePercent,
      expiries,
      metrics.breakevens,
      clampedTargetMs,
      minMs,
      effectiveTargetSpot,
    ]
  );

  const projectedAtTarget = useMemo(() => {
    if (activeLegs.length === 0) {
      return { projectedProfit: 0, expiryAtTarget: 0 };
    }
    const projectedProfit = computeTargetPnlAtSpot(
      effectiveTargetSpot,
      activeLegs,
      chain,
      0,
      expiry.daysToExpiry,
      ivShift,
      expiries,
      spot,
      clampedTargetMs,
      minMs
    );
    const expiryAtTarget = computeExpiryPnlAtSpot(effectiveTargetSpot, activeLegs);
    return { projectedProfit, expiryAtTarget };
  }, [
    activeLegs,
    effectiveTargetSpot,
    chain,
    expiry.daysToExpiry,
    ivShift,
    expiries,
    spot,
    clampedTargetMs,
    minMs,
  ]);

  const { zeroOffset } = useMemo(() => {
    if (series.length === 0) return { zeroOffset: 0.5 };
    const values = series.flatMap((d) => [d.expiryPnl, 0]);
    const maxVal = Math.max(...values);
    const minVal = Math.min(...values);
    if (maxVal <= 0) return { zeroOffset: 0 };
    if (minVal >= 0) return { zeroOffset: 1 };
    return { zeroOffset: maxVal / (maxVal - minVal) };
  }, [series]);

  const spotDomain = useMemo<[number, number]>(() => {
    if (series.length === 0) return [spot - 1000, spot + 1000];
    return [series[0].spot, series[series.length - 1].spot];
  }, [series, spot]);

  const spotSliderRange = useMemo(() => {
    const pctSpan = Math.max(rangePercent, 5) / 100;
    const minS = Math.max(
      1,
      Math.floor((spot * (1 - pctSpan)) / spotStep) * spotStep
    );
    const maxS = Math.ceil((spot * (1 + pctSpan)) / spotStep) * spotStep;
    const fineStep = Math.max(1, Math.round(spotStep / 10));
    return { min: minS, max: Math.max(maxS, minS + spotStep), step: fineStep };
  }, [spot, rangePercent, spotStep]);

  // Dynamic pixel-based horizontal & vertical staggering for close Breakeven labels (< 80px)
  const breakevenLayouts = useMemo<BreakevenLayout[]>(() => {
    const plotLeft = CHART_MARGIN_LEFT + Y_AXIS_WIDTH;
    const plotRight = Math.max(plotLeft + 120, chartWidth - CHART_MARGIN_RIGHT);
    const plotWidth = plotRight - plotLeft;
    const domainSpan = Math.max(spotDomain[1] - spotDomain[0], 1);

    const visible = metrics.breakevens
      .filter((be) => be >= spotDomain[0] && be <= spotDomain[1])
      .sort((a, b) => a - b);

    const toPx = (val: number) =>
      plotLeft + ((val - spotDomain[0]) / domainSpan) * plotWidth;

    const lastXByTier: number[] = [-Infinity, -Infinity, -Infinity, -Infinity];
    const items: BreakevenLayout[] = [];

    for (let i = 0; i < visible.length; i++) {
      const be = visible[i];
      const px = toPx(be);
      const prevPx = i > 0 ? toPx(visible[i - 1]) : -Infinity;
      const nextPx = i < visible.length - 1 ? toPx(visible[i + 1]) : Infinity;
      const closeToPrev = px - prevPx < 80;
      const closeToNext = nextPx - px < 80;

      let tier = 0;
      for (let t = 0; t < lastXByTier.length; t++) {
        if (px - lastXByTier[t] >= 80) {
          tier = t;
          break;
        }
        if (t === lastXByTier.length - 1) {
          tier = (i % 3);
        }
      }
      if (closeToPrev && tier === 0) {
        tier = 1;
      }
      lastXByTier[tier] = px;

      let dx = 0;
      let anchor: 'start' | 'middle' | 'end' = 'middle';
      if (closeToNext && !closeToPrev) {
        dx = -6;
        anchor = 'end';
      } else if (closeToPrev) {
        dx = 6;
        anchor = 'start';
      }

      // Clamp edge labels inside plot bounds
      if (px < plotLeft + 44) {
        anchor = 'start';
        dx = 4;
      } else if (px > plotRight - 44) {
        anchor = 'end';
        dx = -4;
      }

      const label = be.toLocaleString('en-IN', {
        minimumFractionDigits: be % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      });

      items.push({ be, label, tier, dx, anchor });
    }
    return items;
  }, [metrics.breakevens, spotDomain, chartWidth]);

  // Build Time Dropdown Options (09:15 AM to 03:30 PM IST, clamped to [minMs, maxMs])
  const { timeOptions, selectedTimeKey } = useMemo(() => {
    const stepMins = isZeroDte ? 5 : 15;
    const opts: TimeSlotOption[] = [];

    for (
      let minsOfDay = MARKET_OPEN_MINUTES_IST;
      minsOfDay <= MARKET_CLOSE_MINUTES_IST;
      minsOfDay += stepMins
    ) {
      const hh = Math.floor(minsOfDay / 60);
      const mm = minsOfDay % 60;
      const slotMs = istDateTimeToEpochMs(selectedIst.isoDate, hh, mm);
      if (slotMs < minMs || slotMs > maxMs) continue;
      const key = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const isSlotNow = Math.abs(slotMs - minMs) < 60_000;
      opts.push({
        key,
        label: `${formatIstTime12h(hh, mm)}${
          isSlotNow ? ' (Now)' : minsOfDay === MARKET_CLOSE_MINUTES_IST ? ' (Close)' : ''
        }`,
        ms: slotMs,
      });
    }

    const currentKey = `${String(selectedIst.hour).padStart(2, '0')}:${String(
      selectedIst.minute
    ).padStart(2, '0')}`;

    if (!opts.some((o) => o.key === currentKey)) {
      opts.push({
        key: currentKey,
        label: `${formatIstTime12h(selectedIst.hour, selectedIst.minute)}${
          isAtNow ? ' (Now)' : ''
        }`,
        ms: clampedTargetMs,
      });
    }

    opts.sort((a, b) => a.ms - b.ms);
    return { timeOptions: opts, selectedTimeKey: currentKey };
  }, [selectedIst, isZeroDte, minMs, maxMs, clampedTargetMs, isAtNow]);

  const handleTimeSliderChange = (rawVal: number) => {
    if (!canSimulateTime) return;
    if (rawVal <= 0) {
      setTargetTimestampMs(null);
      return;
    }
    if (rawVal >= totalMinutesSpan) {
      setTargetTimestampMs(maxMs);
      return;
    }
    setTargetTimestampMs(Math.min(minMs + rawVal * 60_000, maxMs));
  };

  const handleDateChange = (nextIso: string) => {
    if (!canSimulateTime || !/^\d{4}-\d{2}-\d{2}$/.test(nextIso)) return;
    const clampedIso =
      nextIso < nowIst.isoDate
        ? nowIst.isoDate
        : nextIso > expiryIst.isoDate
        ? expiryIst.isoDate
        : nextIso;

    let targetHour = selectedIst.hour;
    let targetMinute = selectedIst.minute;
    const minsOfDay = targetHour * 60 + targetMinute;

    if (
      minsOfDay < MARKET_OPEN_MINUTES_IST ||
      minsOfDay > MARKET_CLOSE_MINUTES_IST
    ) {
      targetHour = clampedIso === expiryIst.isoDate ? 15 : 9;
      targetMinute = clampedIso === expiryIst.isoDate ? 30 : 15;
    }

    const candidateMs = istDateTimeToEpochMs(clampedIso, targetHour, targetMinute);
    const clamped = Math.min(Math.max(candidateMs, minMs), maxMs);
    setTargetTimestampMs(clamped <= minMs ? null : clamped);
  };

  const handleTimeSelectChange = (hhmm: string) => {
    if (!canSimulateTime) return;
    const [hh, mm] = hhmm.split(':').map((n) => Number(n));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
    const candidateMs = istDateTimeToEpochMs(selectedIst.isoDate, hh, mm);
    const clamped = Math.min(Math.max(candidateMs, minMs), maxMs);
    setTargetTimestampMs(clamped <= minMs ? null : clamped);
  };

  const handleNudgeMinutes = (deltaMinutes: number) => {
    if (!canSimulateTime) return;
    const nextMs = Math.min(
      Math.max(clampedTargetMs + deltaMinutes * 60_000, minMs),
      maxMs
    );
    setTargetTimestampMs(nextMs <= minMs ? null : nextMs);
  };

  const handleSetTargetSpot = (nextSpot: number) => {
    if (!Number.isFinite(nextSpot) || nextSpot <= 0) return;
    const rounded = Number(nextSpot.toFixed(2));
    setTargetSpotOverride(rounded);
    setSpotInputText(Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2));
  };

  const handleResetAll = () => {
    setTargetTimestampMs(null);
    setTargetSpotOverride(null);
    setSpotInputText('');
    setIvShift(0);
  };

  const statusText = useMemo(() => {
    const dtLabel = formatIstDateTimeSummary(clampedTargetMs);
    const durLabel = formatDurationRemaining(minutesRemaining);
    return `${dtLabel} (${durLabel})`;
  }, [clampedTargetMs, minutesRemaining]);

  const compactTimeContext = useMemo(() => {
    if (isAtExpiry) return 'At Expiry';
    if (isAtNow) return 'Now';
    return formatDurationRemaining(minutesRemaining).replace(' to expiry', ' left');
  }, [isAtExpiry, isAtNow, minutesRemaining]);

  const breakevenSummary =
    metrics.breakevens.length === 0
      ? '—'
      : metrics.breakevens
          .map((be) =>
            be.toLocaleString('en-IN', {
              minimumFractionDigits: be % 1 === 0 ? 0 : 2,
              maximumFractionDigits: 2,
            })
          )
          .join(' · ');

  const targetSpotPct =
    spot > 0 ? ((effectiveTargetSpot - spot) / spot) * 100 : 0;

  return (
    <section
      aria-label="Interactive Payoff Chart"
      className="flex flex-col rounded-lg border border-slate-200 bg-white shadow-xs xl:h-full xl:min-h-0 xl:overflow-y-auto overscroll-contain"
    >
      {/* Header & Legend */}
      <div className="sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Payoff Chart
          </h2>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-4 bg-emerald-600"
              />
              <span>Expiry Payoff</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-4 border-t-2 border-dashed border-blue-600"
              />
              <span>
                Target / Current ({compactTimeContext})
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Spot price range"
            className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5"
          >
            {[4, 5, 8, 12].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setRangePercent(pct)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  rangePercent === pct
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                ±{pct}%
              </button>
            ))}
          </div>

          {onEditInChain && (
            <button
              type="button"
              onClick={onEditInChain}
              title="Edit strategy legs and strikes in Option Chain"
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}
        </div>
      </div>

      {/* Derived Payoff Summary Strip */}
      <div className="grid shrink-0 grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-50/70 sm:grid-cols-4 sm:divide-y-0">
        <div className="px-3.5 py-2">
          <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-slate-500">
            <span className="truncate">
              Projected Profit ({compactTimeContext})
            </span>
            {isTargetSpotModified && (
              <span className="font-mono text-[10px] text-blue-600 shrink-0">
                @ {formatNiftyPrice(effectiveTargetSpot, 0)}
              </span>
            )}
          </div>
          <div
            className={`mt-0.5 font-mono text-xs font-bold ${
              activeLegs.length === 0
                ? 'text-slate-400'
                : projectedAtTarget.projectedProfit >= 0
                ? 'text-emerald-600'
                : 'text-rose-600'
            }`}
          >
            {activeLegs.length === 0
              ? '—'
              : formatSignedINR(projectedAtTarget.projectedProfit, 2)}
          </div>
        </div>

        <div className="px-3.5 py-2">
          <div className="text-[10px] font-medium text-slate-500">Max Profit</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-emerald-600">
            {activeLegs.length === 0
              ? '—'
              : metrics.maxProfit === 'UNLIMITED'
              ? 'Unlimited'
              : formatSignedINR(metrics.maxProfit, 2)}
          </div>
        </div>

        <div className="px-3.5 py-2">
          <div className="text-[10px] font-medium text-slate-500">Max Loss</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-rose-600">
            {activeLegs.length === 0
              ? '—'
              : metrics.maxLoss === 'UNLIMITED'
              ? 'Unlimited'
              : formatSignedINR(metrics.maxLoss, 2)}
          </div>
        </div>

        <div className="px-3.5 py-2">
          <div className="text-[10px] font-medium text-slate-500">Breakevens</div>
          <div className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-800">
            {activeLegs.length === 0 ? '—' : breakevenSummary}
          </div>
        </div>
      </div>

      {/* Chart Viewport */}
      <div
        ref={chartContainerRef}
        className="relative h-[370px] shrink-0 w-full px-2 pt-2 pb-2"
      >
        {activeLegs.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            Add at least one active leg in the Strategy Builder to plot payoff curves.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={series}
              margin={{
                top: CHART_MARGIN_TOP,
                right: CHART_MARGIN_RIGHT,
                left: CHART_MARGIN_LEFT,
                bottom: 8,
              }}
            >
              <defs>
                <linearGradient id="expiryAreaSplitLight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset={0} stopColor="#16A34A" stopOpacity={0.22} />
                  <stop offset={zeroOffset} stopColor="#16A34A" stopOpacity={0.04} />
                  <stop offset={zeroOffset} stopColor="#DC2626" stopOpacity={0.04} />
                  <stop offset={1} stopColor="#DC2626" stopOpacity={0.22} />
                </linearGradient>
                <linearGradient id="expiryStrokeSplitLight" x1="0" y1="0" x2="0" y2="1">
                  <stop offset={0} stopColor="#16A34A" />
                  <stop offset={zeroOffset} stopColor="#16A34A" />
                  <stop offset={zeroOffset} stopColor="#DC2626" />
                  <stop offset={1} stopColor="#DC2626" />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="#E2E8F0"
                strokeDasharray="3 3"
                vertical={false}
              />

              <XAxis
                dataKey="spot"
                type="number"
                domain={spotDomain}
                tickFormatter={(val: number) => val.toLocaleString('en-IN')}
                stroke="#94A3B8"
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1' }}
                minTickGap={36}
              />

              <YAxis
                tickFormatter={(val: number) =>
                  Math.abs(val) >= 1000
                    ? `${val < 0 ? '-' : ''}₹${(Math.abs(val) / 1000).toFixed(1)}k`
                    : `₹${val}`
                }
                stroke="#94A3B8"
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
                width={Y_AXIS_WIDTH}
              />

              <Tooltip
                content={<PayoffTooltip spot={spot} symbolLabel={symbolLabel} />}
                cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }}
              />

              <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1} />

              {/* Staggered Breakeven Lines & Labels */}
              {breakevenLayouts.map((item) => {
                const plotLeft = CHART_MARGIN_LEFT + Y_AXIS_WIDTH;
                const plotRight = Math.max(
                  plotLeft + 120,
                  chartWidth - CHART_MARGIN_RIGHT
                );
                return (
                  <ReferenceLine
                    key={item.be}
                    x={item.be}
                    stroke="#64748B"
                    strokeDasharray="2 3"
                    strokeWidth={1}
                    label={(props: {
                      viewBox?: { x?: number; y?: number; height?: number };
                    }) => {
                      const vx = props?.viewBox?.x ?? 0;
                      const vy = props?.viewBox?.y ?? CHART_MARGIN_TOP;
                      const textStr = `BE ${item.label}`;
                      const pillW = textStr.length * 6.2 + 10;
                      const rawTextX = vx + item.dx;
                      const boxX =
                        item.anchor === 'start'
                          ? Math.min(rawTextX, plotRight - pillW - 2)
                          : item.anchor === 'end'
                          ? Math.max(rawTextX - pillW, plotLeft + 2)
                          : Math.max(
                              plotLeft + 2,
                              Math.min(rawTextX - pillW / 2, plotRight - pillW - 2)
                            );
                      const boxY = Math.max(4, vy - 38 + item.tier * 20);
                      return (
                        <g style={{ pointerEvents: 'none' }}>
                          <rect
                            x={boxX}
                            y={boxY}
                            width={pillW}
                            height={17}
                            rx={3}
                            fill="rgba(255,255,255,0.94)"
                            stroke="#CBD5E1"
                            strokeWidth={0.8}
                          />
                          <text
                            x={boxX + pillW / 2}
                            y={boxY + 12}
                            textAnchor="middle"
                            fill="#334155"
                            fontSize={10}
                            fontWeight={600}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {textStr}
                          </text>
                        </g>
                      );
                    }}
                  />
                );
              })}

              {/* Muted live Spot reference when user drags Target Spot away */}
              {isTargetSpotModified && (
                <ReferenceLine
                  x={Number(spot.toFixed(2))}
                  stroke="#94A3B8"
                  strokeDasharray="3 3"
                  strokeWidth={1.2}
                  label={{
                    value: `Spot ${formatNiftyPrice(spot, 0)}`,
                    position: 'insideBottomLeft',
                    fill: '#64748B',
                    fontSize: 10,
                    fontFamily: 'JetBrains Mono',
                  }}
                />
              )}

              {/* Active Vertical Spot / Target Line + Floating Projected Profit Callout */}
              <ReferenceLine
                x={Number(effectiveTargetSpot.toFixed(2))}
                stroke={isTargetSpotModified ? '#2563EB' : '#EA580C'}
                strokeDasharray="4 4"
                strokeWidth={1.75}
                label={(props: {
                  viewBox?: { x?: number; y?: number; height?: number };
                }) => {
                  const vx = props?.viewBox?.x ?? 0;
                  const vy = props?.viewBox?.y ?? CHART_MARGIN_TOP;
                  const plotLeft = CHART_MARGIN_LEFT + Y_AXIS_WIDTH;
                  const plotRight = Math.max(
                    plotLeft + 140,
                    chartWidth - CHART_MARGIN_RIGHT
                  );

                  const profitVal = projectedAtTarget.projectedProfit;
                  const isProfit = profitVal >= 0;
                  const pnlText = `Projected Profit: ${formatSignedINR(profitVal, 2)}`;
                  const boxW = Math.max(150, pnlText.length * 6.5 + 18);
                  const boxH = 24;
                  const boxX = Math.max(
                    plotLeft + 4,
                    Math.min(vx - boxW / 2, plotRight - boxW - 4)
                  );

                  // Place Spot/Target pill cleanly inside top edge so it never overlaps BE tags above vy
                  const spotTagText = isTargetSpotModified
                    ? `Target ${formatNiftyPrice(effectiveTargetSpot, 0)}`
                    : `Spot ${formatNiftyPrice(effectiveTargetSpot, 0)}`;
                  const spotPillW = Math.max(82, spotTagText.length * 6.3 + 12);
                  const spotPillH = 18;
                  const spotPillX = Math.max(
                    plotLeft + 2,
                    Math.min(vx - spotPillW / 2, plotRight - spotPillW - 2)
                  );
                  const spotPillY = vy + 4;
                  const badgeY = spotPillY + spotPillH + 10;

                  return (
                    <g style={{ pointerEvents: 'none' }}>
                      <rect
                        x={spotPillX}
                        y={spotPillY}
                        width={spotPillW}
                        height={spotPillH}
                        rx={3}
                        fill="rgba(255,255,255,0.96)"
                        stroke={isTargetSpotModified ? '#2563EB' : '#EA580C'}
                        strokeWidth={1}
                      />
                      <text
                        x={spotPillX + spotPillW / 2}
                        y={spotPillY + 12.5}
                        textAnchor="middle"
                        fill={isTargetSpotModified ? '#2563EB' : '#EA580C'}
                        fontSize={10.5}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {spotTagText}
                      </text>
                      <circle
                        cx={vx}
                        cy={badgeY + boxH / 2}
                        r={3.5}
                        fill={isProfit ? '#16A34A' : '#DC2626'}
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                      />
                      <rect
                        x={boxX}
                        y={badgeY}
                        width={boxW}
                        height={boxH}
                        rx={5}
                        fill={isProfit ? '#ECFDF5' : '#FEF2F2'}
                        stroke={isProfit ? '#16A34A' : '#DC2626'}
                        strokeWidth={1.1}
                      />
                      <text
                        x={boxX + boxW / 2}
                        y={badgeY + 15.5}
                        textAnchor="middle"
                        fill={isProfit ? '#15803D' : '#B91C1C'}
                        fontSize={11}
                        fontWeight={700}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pnlText}
                      </text>
                    </g>
                  );
                }}
              />

              <Area
                type="linear"
                dataKey="expiryPnl"
                stroke="url(#expiryStrokeSplitLight)"
                strokeWidth={2}
                fill="url(#expiryAreaSplitLight)"
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="targetPnl"
                stroke="#2563EB"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Interactive Date & Time + Target Spot + IV Shift Simulator */}
      <div className="grid shrink-0 grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 bg-slate-50 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Calendar Date & Minute-Level Time Simulator */}
        <div className="flex flex-col justify-between gap-2.5 px-4 py-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Date &amp; Time Simulator</span>
            </div>

            <div className="flex items-center gap-2 font-mono text-xs">
              <span
                className={`font-semibold ${
                  isAtExpiry
                    ? 'text-emerald-700'
                    : isAtNow
                    ? 'text-slate-700'
                    : 'text-orange-600'
                }`}
              >
                {statusText}
              </span>
            </div>
          </div>

          {/* Calendar Date Picker + Market-Hours Time Selector + Expiry Quick Button */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor="sim-target-date" className="sr-only">
                Target Calendar Date
              </label>
              <input
                id="sim-target-date"
                type="date"
                min={nowIst.isoDate}
                max={expiryIst.isoDate}
                disabled={!canSimulateTime}
                value={selectedIst.isoDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <label htmlFor="sim-target-time" className="sr-only">
                Target Time (IST)
              </label>
              <select
                id="sim-target-time"
                disabled={!canSimulateTime}
                value={selectedTimeKey}
                onChange={(e) => handleTimeSelectChange(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none disabled:opacity-50"
              >
                {timeOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!canSimulateTime || isAtExpiry}
              onClick={() => setTargetTimestampMs(maxMs)}
              className={`rounded border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isAtExpiry
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-500 hover:text-blue-700 disabled:opacity-45'
              }`}
            >
              Expiry 3:30 PM
            </button>
          </div>

          {/* Fine-Grained Intraday Time Slider (5m on 0DTE, 15m on multi-day) */}
          <div>
            <input
              id="target-time-slider"
              aria-label="Simulate time to expiry"
              type="range"
              min={0}
              max={sliderMax}
              step={sliderStepMinutes}
              disabled={!canSimulateTime}
              value={sliderValue}
              onChange={(e) => handleTimeSliderChange(Number(e.target.value))}
              className="terminal-slider w-full disabled:opacity-50"
            />
          </div>

          {/* Quick Step Buttons + Full Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: '-1h', delta: -60 },
                { label: '-15m', delta: -15 },
                { label: '+15m', delta: 15 },
                { label: '+1h', delta: 60 },
              ].map((btn) => {
                const disabled =
                  !canSimulateTime ||
                  (btn.delta < 0 && isAtNow) ||
                  (btn.delta > 0 && isAtExpiry);
                return (
                  <button
                    key={btn.label}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleNudgeMinutes(btn.delta)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] text-slate-500 whitespace-nowrap">
                {sliderStepMinutes}m step
              </span>
              <button
                type="button"
                disabled={isAtNow && !isTargetSpotModified && ivShift === 0}
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Target Spot Simulator + IV Shift */}
        <div className="flex flex-col justify-between gap-3 px-4 py-3 lg:col-span-5">
          {/* Target Spot Controls */}
          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <label
                htmlFor="target-spot-input"
                className="font-semibold text-slate-800"
              >
                Target Spot
              </label>
              <div className="flex items-center gap-2 font-mono">
                <span
                  className={`text-[11px] font-semibold ${
                    !isTargetSpotModified
                      ? 'text-slate-500'
                      : targetSpotPct >= 0
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                  }`}
                >
                  {isTargetSpotModified
                    ? `${targetSpotPct >= 0 ? '+' : ''}${targetSpotPct.toFixed(2)}%`
                    : 'Live Spot'}
                </span>
                {isTargetSpotModified && (
                  <button
                    type="button"
                    onClick={() => {
                      setTargetSpotOverride(null);
                      setSpotInputText('');
                    }}
                    className="font-sans text-[11px] font-medium text-slate-500 underline hover:text-slate-900"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <div className="flex items-center rounded border border-slate-300 bg-white shrink-0">
                <button
                  type="button"
                  aria-label={`Decrease target spot by ${spotStep}`}
                  onClick={() =>
                    handleSetTargetSpot(Math.max(1, effectiveTargetSpot - spotStep))
                  }
                  className="px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  id="target-spot-input"
                  type="number"
                  step={spotStep >= 25 ? 5 : 1}
                  min={1}
                  value={displayedSpotInput}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setSpotInputText(txt);
                    const parsed = parseFloat(txt);
                    if (Number.isFinite(parsed) && parsed > 0) {
                      setTargetSpotOverride(Number(parsed.toFixed(2)));
                    }
                  }}
                  onBlur={() => setSpotInputText('')}
                  className="w-24 border-x border-slate-200 px-2 py-1 text-center font-mono text-xs font-semibold text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={`Increase target spot by ${spotStep}`}
                  onClick={() => handleSetTargetSpot(effectiveTargetSpot + spotStep)}
                  className="px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              <input
                aria-label="Target spot price slider"
                type="range"
                min={spotSliderRange.min}
                max={spotSliderRange.max}
                step={spotSliderRange.step}
                value={Math.min(
                  Math.max(effectiveTargetSpot, spotSliderRange.min),
                  spotSliderRange.max
                )}
                onChange={(e) => handleSetTargetSpot(Number(e.target.value))}
                className="terminal-slider w-full"
              />
            </div>
          </div>

          {/* IV Shift Controls */}
          <div className="border-t border-slate-200/80 pt-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="iv-shift-slider" className="font-medium text-slate-700">
                Implied Volatility Shift
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-orange-600">
                  {ivShift > 0 ? `+${ivShift}%` : `${ivShift}%`}
                </span>
                {ivShift !== 0 && (
                  <button
                    type="button"
                    onClick={() => setIvShift(0)}
                    className="text-[11px] text-slate-500 underline hover:text-slate-800"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            <input
              id="iv-shift-slider"
              type="range"
              min={-10}
              max={10}
              step={0.5}
              value={ivShift}
              onChange={(e) => setIvShift(Number(e.target.value))}
              className="terminal-slider mt-2 w-full"
            />
          </div>
        </div>
      </div>
    </section>
  );
};

