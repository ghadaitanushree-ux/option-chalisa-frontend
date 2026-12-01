import React, { useMemo, useState } from 'react';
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
import {
  ExpiryOption,
  OptionChainRow,
  PayoffChartPoint,
  StrategyLeg,
  StrategyMetrics,
} from '../types/options';
import { buildPayoffSeries } from '../utils/strategyMath';
import { formatNiftyPrice, formatSignedINR } from '../utils/formatters';

interface PayoffChartProps {
  legs: StrategyLeg[];
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  spot: number;
  expiry: ExpiryOption;
  metrics: StrategyMetrics;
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
}

const PayoffTooltip: React.FC<CustomTooltipProps> = ({ active, payload, spot }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const pctMove = spot > 0 ? ((point.spot - spot) / spot) * 100 : 0;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-1.5">
        <span className="text-slate-500">NIFTY at</span>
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

export const PayoffChart: React.FC<PayoffChartProps> = ({
  legs,
  chain,
  expiries,
  spot,
  expiry,
  metrics,
}) => {
  const [daysPassed, setDaysPassed] = useState<number>(0);
  const [ivShift, setIvShift] = useState<number>(0);
  const [rangePercent, setRangePercent] = useState<number>(5);

  const clampedDaysPassed = Math.min(daysPassed, expiry.daysToExpiry);
  const targetDaysRemaining = Math.max(expiry.daysToExpiry - clampedDaysPassed, 0);

  const activeLegs = useMemo(() => legs.filter((l) => l.enabled), [legs]);

  const series = useMemo(
    () =>
      buildPayoffSeries(
        activeLegs,
        chain,
        spot,
        clampedDaysPassed,
        expiry.daysToExpiry,
        ivShift,
        rangePercent,
        expiries,
        metrics.breakevens
      ),
    [
      activeLegs,
      chain,
      spot,
      clampedDaysPassed,
      expiry.daysToExpiry,
      ivShift,
      rangePercent,
      expiries,
      metrics.breakevens,
    ]
  );

  const projectedAtSpot = useMemo(() => {
    if (activeLegs.length === 0 || series.length === 0) {
      return { projectedProfit: 0, expiryAtSpot: 0 };
    }
    let closest = series[0];
    let minDiff = Math.abs(series[0].spot - spot);
    for (const pt of series) {
      const diff = Math.abs(pt.spot - spot);
      if (diff < minDiff) {
        minDiff = diff;
        closest = pt;
      }
    }
    return {
      projectedProfit: closest.targetPnl,
      expiryAtSpot: closest.expiryPnl,
    };
  }, [activeLegs.length, series, spot]);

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

  return (
    <section
      aria-label="Interactive Payoff Chart"
      className="flex flex-col rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      {/* Header & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Payoff Chart
          </h2>
          <div className="flex items-center gap-4 text-xs text-slate-600">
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
                Target / Current (
                {clampedDaysPassed === 0 ? 'T+0 Today' : `T+${clampedDaysPassed}`})
              </span>
            </span>
          </div>
        </div>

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
      </div>

      {/* Derived Payoff Summary Strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-50/70 sm:grid-cols-4 sm:divide-y-0">
        <div className="px-3.5 py-2">
          <div className="text-[10px] font-medium text-slate-500">
            Projected Profit ({clampedDaysPassed === 0 ? 'T+0' : `T+${clampedDaysPassed}`})
          </div>
          <div
            className={`mt-0.5 font-mono text-xs font-bold ${
              activeLegs.length === 0
                ? 'text-slate-400'
                : projectedAtSpot.projectedProfit >= 0
                ? 'text-emerald-600'
                : 'text-rose-600'
            }`}
          >
            {activeLegs.length === 0
              ? '—'
              : formatSignedINR(projectedAtSpot.projectedProfit, 2)}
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
      <div className="relative h-[360px] w-full px-2 pt-4 pb-2">
        {activeLegs.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            Add at least one active leg in the Strategy Builder to plot payoff curves.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={series}
              margin={{ top: 22, right: 22, left: 10, bottom: 8 }}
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
                width={62}
              />

              <Tooltip
                content={<PayoffTooltip spot={spot} />}
                cursor={{ stroke: '#94A3B8', strokeDasharray: '3 3' }}
              />

              <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1} />

              <ReferenceLine
                x={Number(spot.toFixed(2))}
                stroke="#EA580C"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Spot ${formatNiftyPrice(spot, 0)}`,
                  position: 'top',
                  fill: '#EA580C',
                  fontSize: 11,
                  fontFamily: 'JetBrains Mono',
                }}
              />

              {metrics.breakevens.map((be) => {
                if (be < spotDomain[0] || be > spotDomain[1]) return null;
                const beLabel = be.toLocaleString('en-IN', {
                  minimumFractionDigits: be % 1 === 0 ? 0 : 2,
                  maximumFractionDigits: 2,
                });
                return (
                  <ReferenceLine
                    key={be}
                    x={be}
                    stroke="#475569"
                    strokeDasharray="2 3"
                    strokeWidth={1}
                    label={{
                      value: `BE ${beLabel}`,
                      position: 'insideTopRight',
                      fill: '#334155',
                      fontSize: 10,
                      fontFamily: 'JetBrains Mono',
                    }}
                  />
                );
              })}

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

      {/* Interactive Target Date & IV Shift Sliders */}
      <div className="grid grid-cols-1 gap-4 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="target-date-slider" className="font-medium text-slate-700">
              Target Date ({targetDaysRemaining} DTE remaining)
            </label>
            <span className="font-mono font-semibold text-orange-600">
              {clampedDaysPassed === 0
                ? 'T+0 (Today)'
                : targetDaysRemaining === 0
                ? 'At Expiry'
                : `T+${clampedDaysPassed} Days`}
            </span>
          </div>
          <input
            id="target-date-slider"
            type="range"
            min={0}
            max={Math.max(expiry.daysToExpiry, 1)}
            step={1}
            disabled={expiry.daysToExpiry <= 0}
            value={clampedDaysPassed}
            onChange={(e) => setDaysPassed(Number(e.target.value))}
            className="terminal-slider mt-2 w-full disabled:opacity-50"
          />
        </div>

        <div>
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
    </section>
  );
};
