import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CandleBar,
  ChartThemeMode,
} from '../utils/chartEngine';
import {
  FnoInstrument,
} from '../data/fnoInstruments';
import {
  FeedMode,
  LiveQuoteSnapshot,
  OptionChainRow,
} from '../types/options';
import {
  ContributionSeriesPoint,
  LiveBiasTickSample,
  LiveChainHistorySample,
  MARKET_BIAS_INDICES,
  MARKET_BIAS_INTERVALS,
  MarketBiasIndexSymbol,
  MarketBiasInterval,
  OiIvHistogramBucket,
  buildMarketBiasSummary,
  formatIndianContractsDelta,
} from '../utils/marketBiasEngine';

interface MarketBiasPanelProps {
  theme: ChartThemeMode;
  indexSymbol: MarketBiasIndexSymbol;
  onChangeIndexSymbol: (sym: MarketBiasIndexSymbol) => void;
  activePaneSymbol: string;
  activeSpot: number;
  activePrevClose: number;
  chain: OptionChainRow[];
  pcr: number;
  instruments: FnoInstrument[];
  liveQuotesBySymbol: Record<string, LiveQuoteSnapshot>;
  feedMode: FeedMode;
  activeBars: CandleBar[];
  liveBiasHistory: LiveBiasTickSample[];
  liveChainHistory: LiveChainHistorySample[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
}

export const MarketBiasPanel: React.FC<MarketBiasPanelProps> = ({
  theme,
  indexSymbol,
  onChangeIndexSymbol,
  activePaneSymbol,
  activeSpot,
  activePrevClose,
  chain,
  pcr,
  instruments,
  liveQuotesBySymbol,
  feedMode,
  activeBars,
  liveBiasHistory,
  liveChainHistory,
  isExpanded,
  onToggleExpand,
  onClose,
}) => {
  const isDark = theme === 'dark';
  const [interval, setInterval] = useState<MarketBiasInterval>('5m');
  const [contribUnit, setContribUnit] = useState<'PTS' | 'PCT'>('PTS');
  const [hoveredSeriesIdx, setHoveredSeriesIdx] = useState<number | null>(null);
  const [hoveredOiIdx, setHoveredOiIdx] = useState<number | null>(null);
  const [hoveredIvIdx, setHoveredIvIdx] = useState<number | null>(null);
  const [showAllConstituents, setShowAllConstituents] = useState<boolean>(true);

  const summary = useMemo(
    () =>
      buildMarketBiasSummary({
        indexSymbol,
        interval,
        activePaneSymbol,
        activeSpot,
        activePrevClose,
        chain,
        pcr,
        instruments,
        liveQuotesBySymbol,
        feedMode,
        activeBars,
        liveBiasHistory,
        liveChainHistory,
      }),
    [
      indexSymbol,
      interval,
      activePaneSymbol,
      activeSpot,
      activePrevClose,
      chain,
      pcr,
      instruments,
      liveQuotesBySymbol,
      feedMode,
      activeBars,
      liveBiasHistory,
      liveChainHistory,
    ]
  );

  const isPositiveBias = summary.totalContributionPts >= 0;
  const verdictTone =
    summary.biasVerdict.includes('Bullish')
      ? 'text-[#089981]'
      : summary.biasVerdict.includes('Bearish')
      ? 'text-[#F23645]'
      : isDark
      ? 'text-amber-300'
      : 'text-amber-700';

  // Contribution Line SVG geometry
  const contribChart = useMemo(() => {
    const W = 540;
    const H = 166;
    const padL = 48;
    const padR = 14;
    const padT = 18;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = summary.contributionSeries;
    const vals = pts.map((p) =>
      contribUnit === 'PTS' ? p.contributionPts : p.contributionPct
    );
    const rawMin = Math.min(0, ...vals);
    const rawMax = Math.max(0, ...vals);
    const absBound = Math.max(
      Math.abs(rawMin),
      Math.abs(rawMax),
      contribUnit === 'PTS' ? 12 : 0.08
    );
    const maxVal = absBound * 1.15;
    const minVal = -absBound * 1.15;
    const range = maxVal - minVal || 1;

    const yFor = (v: number) => padT + ((maxVal - v) / range) * plotH;
    const xFor = (i: number) =>
      pts.length <= 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;

    const zeroY = yFor(0);
    const coords = pts.map((p, i) => {
      const v = contribUnit === 'PTS' ? p.contributionPts : p.contributionPct;
      return {
        x: xFor(i),
        y: yFor(v),
        val: v,
        point: p,
      };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length > 0
        ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${zeroY.toFixed(
            1
          )} L${coords[0].x.toFixed(1)},${zeroY.toFixed(1)} Z`
        : '';

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      zeroY,
      maxVal,
      minVal,
      coords,
      linePath,
      areaPath,
    };
  }, [summary.contributionSeries, contribUnit]);

  const activeSeriesPoint: ContributionSeriesPoint | null =
    hoveredSeriesIdx !== null && summary.contributionSeries[hoveredSeriesIdx]
      ? summary.contributionSeries[hoveredSeriesIdx]
      : summary.contributionSeries[summary.contributionSeries.length - 1] ?? null;

  // Put OI (Green) & Call OI (Red) Dual Line SVG geometry (centered at 0 line: Add > 0, Unwind < 0)
  const oiChart = useMemo(() => {
    const W = 540;
    const H = 182;
    const padL = 52;
    const padR = 16;
    const padT = 20;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const buckets = summary.histogramBuckets;

    let maxAbs = 100000;
    for (const b of buckets) {
      maxAbs = Math.max(maxAbs, Math.abs(b.ceOiDelta), Math.abs(b.peOiDelta));
    }
    const bound = maxAbs * 1.18;
    const zeroY = padT + plotH * 0.5;
    const halfH = plotH * 0.5;

    const xFor = (i: number) =>
      buckets.length <= 1
        ? padL + plotW / 2
        : padL + (i / (buckets.length - 1)) * plotW;
    const yFor = (val: number) => zeroY - (val / bound) * halfH;

    const coords = buckets.map((b, i) => ({
      x: xFor(i),
      peY: yFor(b.peOiDelta),
      ceY: yFor(b.ceOiDelta),
      bucket: b,
    }));

    const peLinePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.peY.toFixed(1)}`)
      .join(' ');
    const ceLinePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.ceY.toFixed(1)}`)
      .join(' ');

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      zeroY,
      bound,
      coords,
      peLinePath,
      ceLinePath,
      buckets,
    };
  }, [summary.histogramBuckets]);

  // IV Histogram SVG geometry (centered at 0 line: IV Add > 0, IV Unwind < 0)
  const ivChart = useMemo(() => {
    const W = 540;
    const H = 144;
    const padL = 48;
    const padR = 12;
    const padT = 16;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const buckets = summary.histogramBuckets;

    let maxAbs = 0.25;
    for (const b of buckets) {
      maxAbs = Math.max(
        maxAbs,
        Math.abs(b.ceIvDelta),
        Math.abs(b.peIvDelta),
        Math.abs(b.atmIvDelta)
      );
    }
    const bound = maxAbs * 1.18;
    const zeroY = padT + plotH * 0.5;
    const halfH = plotH * 0.5;
    const slotW = buckets.length > 0 ? plotW / buckets.length : plotW;
    const barW = Math.max(1.6, Math.min(13, slotW * 0.36));
    const barGap = slotW > 9 ? 1 : 0.35;

    const yFor = (val: number) => zeroY - (val / bound) * halfH;

    return {
      W,
      H,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      zeroY,
      bound,
      slotW,
      barW,
      barGap,
      yFor,
      buckets,
    };
  }, [summary.histogramBuckets]);

  const activeOiBucket: OiIvHistogramBucket | null =
    hoveredOiIdx !== null && summary.histogramBuckets[hoveredOiIdx]
      ? summary.histogramBuckets[hoveredOiIdx]
      : summary.histogramBuckets[summary.histogramBuckets.length - 1] ?? null;

  const activeIvBucket: OiIvHistogramBucket | null =
    hoveredIvIdx !== null && summary.histogramBuckets[hoveredIvIdx]
      ? summary.histogramBuckets[hoveredIvIdx]
      : summary.histogramBuckets[summary.histogramBuckets.length - 1] ?? null;

  const maxConstituentAbsPts = useMemo(
    () =>
      Math.max(
        1,
        ...summary.constituents.map((c) => Math.abs(c.contributionPts))
      ),
    [summary.constituents]
  );

  return (
    <aside
      aria-label="One Glance Market Bias View"
      className={`flex flex-col transition-colors ${
        isExpanded
          ? 'min-h-0 w-full flex-1 border-l-0'
          : 'relative w-full min-h-[420px] shrink-0 border-t lg:min-h-0 lg:w-[520px] lg:border-t-0 lg:border-l xl:w-[580px]'
      } ${
        isDark
          ? 'border-slate-800 bg-[#0d1117] text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      {/* Top Header */}
      <div
        className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 ${
          isDark
            ? 'border-slate-800 bg-[#131822]'
            : 'border-slate-200 bg-slate-50/90'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-[#f97316]" aria-hidden="true" />
            <h2 className="font-display text-xs font-bold tracking-tight whitespace-nowrap">
              Market Bias
            </h2>
          </div>

          <select
            aria-label="Select Index for Market Bias"
            value={indexSymbol}
            onChange={(e) =>
              onChangeIndexSymbol(e.target.value as MarketBiasIndexSymbol)
            }
            className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold focus:outline-none ${
              isDark
                ? 'border-slate-700 bg-[#0d1117] text-slate-100'
                : 'border-slate-300 bg-white text-slate-900'
            }`}
          >
            {MARKET_BIAS_INDICES.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>

          <div
            className={`flex items-center gap-1.5 text-[11px] font-mono tabular-nums ${
              isDark ? 'text-slate-300' : 'text-slate-700'
            }`}
          >
            <span>{summary.indexSpot.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span
              className={
                summary.indexChgPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
              }
            >
              {summary.indexChgPct >= 0 ? '+' : ''}
              {summary.indexChgPct.toFixed(2)}%
            </span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span className="inline-flex items-center gap-0.5 font-sans font-semibold">
              {summary.biasVerdict.includes('Bullish') ? (
                <TrendingUp className="h-3 w-3 text-[#089981]" aria-hidden="true" />
              ) : summary.biasVerdict.includes('Bearish') ? (
                <TrendingDown className="h-3 w-3 text-[#F23645]" aria-hidden="true" />
              ) : null}
              <span className={verdictTone}>{summary.biasVerdict}</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleExpand}
            title={isExpanded ? 'Dock side-by-side' : 'Expand Market Bias view'}
            aria-label={isExpanded ? 'Dock side-by-side' : 'Expand Market Bias view'}
            className={`rounded p-1 transition-colors ${
              isDark
                ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
                : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            {isExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close Market Bias view"
            aria-label="Close Market Bias view"
            className={`rounded p-1 transition-colors ${
              isDark
                ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300'
                : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
        {/* Clean Unboxed Key Metrics Strip */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 gap-3 border-b pb-3 text-[11px] ${
            isDark ? 'border-slate-800/90' : 'border-slate-200'
          }`}
        >
          <div>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>
              Top 15 Impact
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                isPositiveBias ? 'text-[#089981]' : 'text-[#F23645]'
              }`}
            >
              {summary.totalContributionPts >= 0 ? '+' : ''}
              {summary.totalContributionPts.toFixed(2)} pts
            </div>
            <div
              className={`font-mono text-[10px] ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {summary.advancers} Up / {summary.decliners} Down
            </div>
          </div>

          <div>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>
              Put-Call Ratio
            </div>
            <div
              className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                summary.pcr >= 1.05
                  ? 'text-[#089981]'
                  : summary.pcr <= 0.85
                  ? 'text-[#F23645]'
                  : isDark
                  ? 'text-slate-100'
                  : 'text-slate-900'
              }`}
            >
              {summary.pcr.toFixed(2)}
            </div>
            <div
              className={`text-[10px] ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {summary.pcr >= 1.05
                ? 'Put Support'
                : summary.pcr <= 0.85
                ? 'Call Overhead'
                : 'Balanced OI'}
            </div>
          </div>

          <div>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>
              ATM IV ({interval})
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums">
              {summary.atmIv.toFixed(2)}%
            </div>
            <div
              className={`font-mono text-[10px] ${
                summary.netIvChange >= 0 ? 'text-amber-400' : 'text-sky-400'
              }`}
            >
              {summary.netIvChange >= 0 ? '+' : ''}
              {summary.netIvChange.toFixed(2)}%{' '}
              {summary.ivRegime === 'EXPANDING'
                ? 'Add'
                : summary.ivRegime === 'CRUSHING'
                ? 'Unwind'
                : 'Flat'}
            </div>
          </div>

          <div>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>
              Feed Coverage
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold tabular-nums">
              {summary.liveConstituentsCount}/{summary.totalConstituentsCount}
            </div>
            <div
              className={`text-[10px] ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {summary.liveConstituentsCount === summary.totalConstituentsCount
                ? 'All Live Quotes'
                : summary.liveConstituentsCount > 0
                ? 'Live + Model Blend'
                : 'Weighted Model'}
            </div>
          </div>
        </div>

        {/* SECTION 1: Top 15 Heavyweight Combined Contribution Line (0 Line) */}
        <section
          aria-label="Top 15 Heavyweight Combined Contribution Line"
          className={`rounded-md border p-3 ${
            isDark
              ? 'border-slate-800 bg-[#111620]'
              : 'border-slate-200 bg-slate-50/50'
          }`}
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold tracking-tight">
                Top 15 Heavyweight Combined Contribution (0 Line)
              </h3>
              {activeSeriesPoint && (
                <div
                  className={`mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] tabular-nums ${
                    isDark ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  <span>{activeSeriesPoint.timeLabel} IST</span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span
                    className={
                      activeSeriesPoint.contributionPts >= 0
                        ? 'font-bold text-[#089981]'
                        : 'font-bold text-[#F23645]'
                    }
                  >
                    {activeSeriesPoint.contributionPts >= 0 ? '+' : ''}
                    {activeSeriesPoint.contributionPts.toFixed(2)} pts (
                    {activeSeriesPoint.contributionPct >= 0 ? '+' : ''}
                    {activeSeriesPoint.contributionPct.toFixed(3)}%)
                  </span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span>
                    {activeSeriesPoint.contributionPts >= 0
                      ? 'Bullish Zone (> 0)'
                      : 'Bearish Zone (< 0)'}
                  </span>
                </div>
              )}
            </div>

            <div
              role="group"
              aria-label="Contribution unit"
              className={`flex items-center gap-0.5 rounded border p-0.5 ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117]'
                  : 'border-slate-200 bg-white'
              }`}
            >
              {(['PTS', 'PCT'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={contribUnit === unit}
                  onClick={() => setContribUnit(unit)}
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    contribUnit === unit
                      ? 'bg-[#f97316] text-white'
                      : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {unit === 'PTS' ? 'Points' : 'Wt %'}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${contribChart.W} ${contribChart.H}`}
              className="h-[168px] w-full select-none overflow-visible"
              onMouseLeave={() => setHoveredSeriesIdx(null)}
            >
              <defs>
                <clipPath id={`clip-bull-${indexSymbol}`}>
                  <rect
                    x={contribChart.padL}
                    y={contribChart.padT}
                    width={contribChart.plotW}
                    height={Math.max(0, contribChart.zeroY - contribChart.padT)}
                  />
                </clipPath>
                <clipPath id={`clip-bear-${indexSymbol}`}>
                  <rect
                    x={contribChart.padL}
                    y={contribChart.zeroY}
                    width={contribChart.plotW}
                    height={Math.max(
                      0,
                      contribChart.padT + contribChart.plotH - contribChart.zeroY
                    )}
                  />
                </clipPath>
              </defs>

              {/* Bullish & Bearish subtle zone tints */}
              <rect
                x={contribChart.padL}
                y={contribChart.padT}
                width={contribChart.plotW}
                height={Math.max(0, contribChart.zeroY - contribChart.padT)}
                fill="#089981"
                fillOpacity={isDark ? 0.045 : 0.035}
              />
              <rect
                x={contribChart.padL}
                y={contribChart.zeroY}
                width={contribChart.plotW}
                height={Math.max(
                  0,
                  contribChart.padT + contribChart.plotH - contribChart.zeroY
                )}
                fill="#F23645"
                fillOpacity={isDark ? 0.045 : 0.035}
              />

              {/* Top & Bottom Y Axis Gridlines */}
              <line
                x1={contribChart.padL}
                x2={contribChart.W - contribChart.padR}
                y1={contribChart.padT}
                y2={contribChart.padT}
                stroke={isDark ? '#1e293b' : '#e2e8f0'}
                strokeDasharray="3 3"
              />
              <line
                x1={contribChart.padL}
                x2={contribChart.W - contribChart.padR}
                y1={contribChart.padT + contribChart.plotH}
                y2={contribChart.padT + contribChart.plotH}
                stroke={isDark ? '#1e293b' : '#e2e8f0'}
                strokeDasharray="3 3"
              />

              {/* 0 Reference Line */}
              <line
                x1={contribChart.padL}
                x2={contribChart.W - contribChart.padR}
                y1={contribChart.zeroY}
                y2={contribChart.zeroY}
                stroke={isDark ? '#64748b' : '#94a3b8'}
                strokeWidth={1.35}
                strokeDasharray="5 3"
              />

              {/* Y Axis Labels */}
              <text
                x={contribChart.padL - 6}
                y={contribChart.padT + 4}
                textAnchor="end"
                fill={isDark ? '#94a3b8' : '#64748b'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {contribUnit === 'PTS'
                  ? `+${contribChart.maxVal.toFixed(0)}`
                  : `+${contribChart.maxVal.toFixed(2)}%`}
              </text>
              <text
                x={contribChart.padL - 6}
                y={contribChart.zeroY + 3}
                textAnchor="end"
                fill={isDark ? '#e2e8f0' : '#0f172a'}
                fontSize="10"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                0
              </text>
              <text
                x={contribChart.padL - 6}
                y={contribChart.padT + contribChart.plotH}
                textAnchor="end"
                fill={isDark ? '#94a3b8' : '#64748b'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {contribUnit === 'PTS'
                  ? contribChart.minVal.toFixed(0)
                  : `${contribChart.minVal.toFixed(2)}%`}
              </text>

              {/* Zone Labels */}
              <text
                x={contribChart.padL + 6}
                y={contribChart.padT + 11}
                fill="#089981"
                fillOpacity={0.78}
                fontSize="9"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                BULLISH &gt; 0
              </text>
              <text
                x={contribChart.padL + 6}
                y={contribChart.padT + contribChart.plotH - 5}
                fill="#F23645"
                fillOpacity={0.78}
                fontSize="9"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                BEARISH &lt; 0
              </text>

              {/* Split Bullish/Bearish Area + Combined Contribution Line */}
              {contribChart.areaPath && (
                <>
                  <path
                    d={contribChart.areaPath}
                    fill="#089981"
                    fillOpacity={0.22}
                    clipPath={`url(#clip-bull-${indexSymbol})`}
                  />
                  <path
                    d={contribChart.areaPath}
                    fill="#F23645"
                    fillOpacity={0.22}
                    clipPath={`url(#clip-bear-${indexSymbol})`}
                  />
                  <path
                    d={contribChart.linePath}
                    fill="none"
                    stroke="#089981"
                    strokeWidth={2.2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    clipPath={`url(#clip-bull-${indexSymbol})`}
                  />
                  <path
                    d={contribChart.linePath}
                    fill="none"
                    stroke="#F23645"
                    strokeWidth={2.2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    clipPath={`url(#clip-bear-${indexSymbol})`}
                  />
                </>
              )}

              {/* X-Axis Timestamps */}
              {contribChart.coords
                .filter(
                  (_, idx) =>
                    idx === 0 ||
                    idx === Math.floor(contribChart.coords.length / 2) ||
                    idx === contribChart.coords.length - 1
                )
                .map((c, idx) => (
                  <text
                    key={`tx-${idx}`}
                    x={c.x}
                    y={contribChart.H - 6}
                    textAnchor="middle"
                    fill={isDark ? '#64748b' : '#94a3b8'}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {c.point.timeLabel}
                  </text>
                ))}

              {/* Hover Guide & Point */}
              {hoveredSeriesIdx !== null && contribChart.coords[hoveredSeriesIdx] && (
                <>
                  <line
                    x1={contribChart.coords[hoveredSeriesIdx].x}
                    x2={contribChart.coords[hoveredSeriesIdx].x}
                    y1={contribChart.padT}
                    y2={contribChart.padT + contribChart.plotH}
                    stroke={isDark ? '#94a3b8' : '#475569'}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={contribChart.coords[hoveredSeriesIdx].x}
                    cy={contribChart.coords[hoveredSeriesIdx].y}
                    r={4}
                    fill={
                      contribChart.coords[hoveredSeriesIdx].val >= 0
                        ? '#089981'
                        : '#F23645'
                    }
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                </>
              )}

              {/* End Value Dot */}
              {contribChart.coords.length > 0 && (
                <circle
                  cx={contribChart.coords[contribChart.coords.length - 1].x}
                  cy={contribChart.coords[contribChart.coords.length - 1].y}
                  r={3.5}
                  fill={
                    contribChart.coords[contribChart.coords.length - 1].val >= 0
                      ? '#089981'
                      : '#F23645'
                  }
                />
              )}

              {/* Invisible hover columns */}
              {contribChart.coords.map((c, i) => {
                const colW =
                  contribChart.coords.length > 1
                    ? contribChart.plotW / contribChart.coords.length
                    : contribChart.plotW;
                return (
                  <rect
                    key={`hit-s-${i}`}
                    x={c.x - colW / 2}
                    y={contribChart.padT}
                    width={colW}
                    height={contribChart.plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredSeriesIdx(i)}
                  />
                );
              })}
            </svg>
          </div>
        </section>

        {/* SECTION 2: Put OI (Green) & Call OI (Red) Dual Line Chart & IV Histogram */}
        <section
          aria-label="Put OI and Call OI Dual Line Chart and IV Change"
          className={`rounded-md border p-3 space-y-3 ${
            isDark
              ? 'border-slate-800 bg-[#111620]'
              : 'border-slate-200 bg-slate-50/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold tracking-tight">
                Put OI (Green) vs Call OI (Red) Change
              </h3>
              <p
                className={`text-[10.5px] ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Net OI Add (+) above 0 vs Unwind (−) below 0 · Hover for Spot &amp; OI Δ
              </p>
            </div>

            <div
              role="group"
              aria-label="OI and IV timeframe"
              className={`flex items-center gap-0.5 rounded border p-0.5 ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117]'
                  : 'border-slate-200 bg-white'
              }`}
            >
              {MARKET_BIAS_INTERVALS.map((iv) => (
                <button
                  key={iv}
                  type="button"
                  aria-pressed={interval === iv}
                  onClick={() => {
                    setInterval(iv);
                    setHoveredOiIdx(null);
                    setHoveredIvIdx(null);
                  }}
                  className={`rounded px-2 py-0.5 font-mono text-[10.5px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    interval === iv
                      ? 'bg-[#f97316] text-white'
                      : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {iv}
                </button>
              ))}
            </div>
          </div>

          {/* Unified Put OI (Green) & Call OI (Red) Dual Line Chart */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">OI Flow ({interval})</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#089981]">
                  <span className="h-[2.5px] w-3.5 rounded-full bg-[#089981]" />
                  Put OI (PE)
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F23645]">
                  <span className="h-[2.5px] w-3.5 rounded-full bg-[#F23645]" />
                  Call OI (CE)
                </span>
              </div>

              {activeOiBucket && (
                <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[10px]">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                    {activeOiBucket.label}
                  </span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span
                    className={`font-semibold ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    Spot{' '}
                    {activeOiBucket.spotPrice.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span className="text-[#089981] font-semibold">
                    PE {formatIndianContractsDelta(activeOiBucket.peOiDelta)}{' '}
                    {activeOiBucket.peOiDelta >= 0 ? 'Add' : 'Unwind'}
                  </span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span className="text-[#F23645] font-semibold">
                    CE {formatIndianContractsDelta(activeOiBucket.ceOiDelta)}{' '}
                    {activeOiBucket.ceOiDelta >= 0 ? 'Add' : 'Unwind'}
                  </span>
                </div>
              )}
            </div>

            <div className="relative w-full">
              <svg
                viewBox={`0 0 ${oiChart.W} ${oiChart.H}`}
                className="h-[178px] w-full cursor-crosshair select-none overflow-visible"
                onMouseMove={(e) => {
                  if (oiChart.coords.length === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0) return;
                  const svgX = ((e.clientX - rect.left) / rect.width) * oiChart.W;
                  const clampedX = Math.max(
                    oiChart.padL,
                    Math.min(oiChart.W - oiChart.padR, svgX)
                  );
                  let nearestIdx = 0;
                  let nearestDist = Infinity;
                  for (let i = 0; i < oiChart.coords.length; i++) {
                    const d = Math.abs(oiChart.coords[i].x - clampedX);
                    if (d < nearestDist) {
                      nearestDist = d;
                      nearestIdx = i;
                    }
                  }
                  setHoveredOiIdx(nearestIdx);
                }}
                onTouchMove={(e) => {
                  const touch = e.touches[0];
                  if (!touch || oiChart.coords.length === 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (rect.width <= 0) return;
                  const svgX = ((touch.clientX - rect.left) / rect.width) * oiChart.W;
                  const clampedX = Math.max(
                    oiChart.padL,
                    Math.min(oiChart.W - oiChart.padR, svgX)
                  );
                  let nearestIdx = 0;
                  let nearestDist = Infinity;
                  for (let i = 0; i < oiChart.coords.length; i++) {
                    const d = Math.abs(oiChart.coords[i].x - clampedX);
                    if (d < nearestDist) {
                      nearestDist = d;
                      nearestIdx = i;
                    }
                  }
                  setHoveredOiIdx(nearestIdx);
                }}
                onMouseLeave={() => setHoveredOiIdx(null)}
              >
                {/* Add (>0) & Unwind (<0) subtle vertical zone tints */}
                <rect
                  x={oiChart.padL}
                  y={oiChart.padT}
                  width={oiChart.plotW}
                  height={Math.max(0, oiChart.zeroY - oiChart.padT)}
                  fill="#089981"
                  fillOpacity={isDark ? 0.035 : 0.025}
                />
                <rect
                  x={oiChart.padL}
                  y={oiChart.zeroY}
                  width={oiChart.plotW}
                  height={Math.max(
                    0,
                    oiChart.padT + oiChart.plotH - oiChart.zeroY
                  )}
                  fill="#F23645"
                  fillOpacity={isDark ? 0.035 : 0.025}
                />

                {/* Grid lines */}
                <line
                  x1={oiChart.padL}
                  x2={oiChart.W - oiChart.padR}
                  y1={oiChart.padT}
                  y2={oiChart.padT}
                  stroke={isDark ? '#1e293b' : '#e2e8f0'}
                  strokeDasharray="3 3"
                />
                <line
                  x1={oiChart.padL}
                  x2={oiChart.W - oiChart.padR}
                  y1={oiChart.padT + oiChart.plotH}
                  y2={oiChart.padT + oiChart.plotH}
                  stroke={isDark ? '#1e293b' : '#e2e8f0'}
                  strokeDasharray="3 3"
                />
                {/* 0 Reference Baseline */}
                <line
                  x1={oiChart.padL}
                  x2={oiChart.W - oiChart.padR}
                  y1={oiChart.zeroY}
                  y2={oiChart.zeroY}
                  stroke={isDark ? '#64748b' : '#94a3b8'}
                  strokeWidth={1.3}
                  strokeDasharray="5 3"
                />

                {/* Y Axis Labels */}
                <text
                  x={oiChart.padL - 6}
                  y={oiChart.padT + 4}
                  textAnchor="end"
                  fill={isDark ? '#94a3b8' : '#64748b'}
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatIndianContractsDelta(oiChart.bound)}
                </text>
                <text
                  x={oiChart.padL - 6}
                  y={oiChart.zeroY + 3}
                  textAnchor="end"
                  fill={isDark ? '#e2e8f0' : '#0f172a'}
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  0
                </text>
                <text
                  x={oiChart.padL - 6}
                  y={oiChart.padT + oiChart.plotH}
                  textAnchor="end"
                  fill={isDark ? '#94a3b8' : '#64748b'}
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatIndianContractsDelta(-oiChart.bound)}
                </text>

                {/* Zone Labels */}
                <text
                  x={oiChart.padL + 6}
                  y={oiChart.padT + 11}
                  fill="#089981"
                  fillOpacity={0.75}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  OI ADD (+)
                </text>
                <text
                  x={oiChart.padL + 6}
                  y={oiChart.padT + oiChart.plotH - 5}
                  fill="#F23645"
                  fillOpacity={0.75}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  OI UNWIND (−)
                </text>

                {/* Call OI (Red) & Put OI (Green) Dual Lines */}
                {oiChart.ceLinePath && (
                  <path
                    d={oiChart.ceLinePath}
                    fill="none"
                    stroke="#F23645"
                    strokeWidth={2.25}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {oiChart.peLinePath && (
                  <path
                    d={oiChart.peLinePath}
                    fill="none"
                    stroke="#089981"
                    strokeWidth={2.35}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}

                {/* Data Point Markers (hover/endpoint always shown; all dots on 15m/1H) */}
                {oiChart.coords.map((c, i) => {
                  const isHover = hoveredOiIdx === i;
                  const isEnd = i === oiChart.coords.length - 1;
                  const showIdleDots = oiChart.coords.length <= 30;
                  if (!isHover && !isEnd && !showIdleDots) return null;
                  const r = isHover ? 4.5 : isEnd ? 3.1 : 2.0;
                  const strokeColor = isHover
                    ? isDark
                      ? '#0d1117'
                      : '#ffffff'
                    : 'none';
                  return (
                    <g key={`oi-pt-${c.bucket.bucketSec}-${i}`}>
                      <circle
                        cx={c.x}
                        cy={c.ceY}
                        r={r}
                        fill="#F23645"
                        stroke={strokeColor}
                        strokeWidth={isHover ? 1.6 : 0}
                      />
                      <circle
                        cx={c.x}
                        cy={c.peY}
                        r={r}
                        fill="#089981"
                        stroke={strokeColor}
                        strokeWidth={isHover ? 1.6 : 0}
                      />
                    </g>
                  );
                })}

                {/* Full-Session X-Axis Timestamps (09:15 -> 15:30 IST) */}
                {oiChart.coords
                  .filter((_, i) => {
                    const len = oiChart.coords.length;
                    if (len <= 8) return true;
                    return (
                      i === 0 ||
                      i === Math.floor((len - 1) * 0.25) ||
                      i === Math.floor((len - 1) * 0.5) ||
                      i === Math.floor((len - 1) * 0.75) ||
                      i === len - 1
                    );
                  })
                  .map((c, idx) => (
                    <text
                      key={`oi-x-${idx}`}
                      x={c.x}
                      y={oiChart.H - 6}
                      textAnchor="middle"
                      fill={isDark ? '#64748b' : '#94a3b8'}
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {c.bucket.label}
                    </text>
                  ))}

                {/* Interactive Hover Crosshair */}
                {hoveredOiIdx !== null && oiChart.coords[hoveredOiIdx] && (
                  <line
                    x1={oiChart.coords[hoveredOiIdx].x}
                    x2={oiChart.coords[hoveredOiIdx].x}
                    y1={oiChart.padT}
                    y2={oiChart.padT + oiChart.plotH}
                    stroke={isDark ? '#94a3b8' : '#475569'}
                    strokeWidth={1.1}
                    strokeDasharray="3 3"
                  />
                )}
              </svg>

              {/* Floating Interactive Tooltip with Spot Price + Put/Call OI Add/Unwind */}
              {hoveredOiIdx !== null &&
                oiChart.coords[hoveredOiIdx] &&
                (() => {
                  const pt = oiChart.coords[hoveredOiIdx];
                  const flipLeft = pt.x > oiChart.W * 0.56;
                  const leftPct = (pt.x / oiChart.W) * 100;
                  const b = pt.bucket;
                  return (
                    <div
                      role="status"
                      className={`pointer-events-none absolute top-2 z-20 min-w-[168px] rounded-md border px-2.5 py-1.5 text-[10.5px] shadow-lg backdrop-blur-sm ${
                        isDark
                          ? 'border-slate-700/90 bg-[#0d1117]/95 text-slate-100'
                          : 'border-slate-300 bg-white/95 text-slate-900'
                      }`}
                      style={{
                        left: `${leftPct}%`,
                        transform: flipLeft
                          ? 'translateX(calc(-100% - 10px))'
                          : 'translateX(10px)',
                      }}
                    >
                      <div
                        className={`mb-1 flex items-center justify-between gap-2 border-b pb-1 font-mono text-[10px] ${
                          isDark
                            ? 'border-slate-800 text-slate-400'
                            : 'border-slate-200 text-slate-500'
                        }`}
                      >
                        <span className="font-semibold text-current">
                          {b.label} IST
                        </span>
                        <span>{indexSymbol}</span>
                      </div>
                      <div className="space-y-0.5 font-mono tabular-nums">
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }
                          >
                            Spot Price
                          </span>
                          <span className="font-bold">
                            {b.spotPrice.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-[#089981]">
                            <span className="h-2 w-2 rounded-full bg-[#089981]" />
                            Put OI
                          </span>
                          <span className="font-bold text-[#089981]">
                            {formatIndianContractsDelta(b.peOiDelta)}{' '}
                            {b.peOiDelta >= 0 ? 'Add' : 'Unwind'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-[#F23645]">
                            <span className="h-2 w-2 rounded-full bg-[#F23645]" />
                            Call OI
                          </span>
                          <span className="font-bold text-[#F23645]">
                            {formatIndianContractsDelta(b.ceOiDelta)}{' '}
                            {b.ceOiDelta >= 0 ? 'Add' : 'Unwind'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
            </div>

            <div
              className={`mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums ${
                isDark ? 'text-slate-400' : 'text-slate-600'
              }`}
            >
              <span>
                Add:{' '}
                <strong className="text-[#089981]">
                  {formatIndianContractsDelta(summary.totalOiAdded)}
                </strong>{' '}
                · Unwind:{' '}
                <strong className="text-[#F23645]">
                  {formatIndianContractsDelta(summary.totalOiUnwound)}
                </strong>
              </span>
              <span>
                Net PE {formatIndianContractsDelta(summary.netPeOiDelta)} · Net CE{' '}
                {formatIndianContractsDelta(summary.netCeOiDelta)}
              </span>
            </div>
          </div>

          {/* IV Change Histogram */}
          <div
            className={`border-t pt-3 ${
              isDark ? 'border-slate-800/80' : 'border-slate-200'
            }`}
          >
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <div className="flex items-center gap-3">
                <span className="font-semibold">IV Change ({interval})</span>
                <span className="inline-flex items-center gap-1 text-amber-500">
                  <span className="h-2 w-2 rounded-[1px] bg-amber-500" />
                  IV Add (+)
                </span>
                <span className="inline-flex items-center gap-1 text-sky-400">
                  <span className="h-2 w-2 rounded-[1px] bg-sky-400" />
                  IV Unwind (−)
                </span>
              </div>
              {activeIvBucket && (
                <div className="font-mono tabular-nums text-[10px]">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                    {activeIvBucket.label}
                  </span>{' '}
                  ·{' '}
                  <span
                    className={
                      activeIvBucket.atmIvDelta >= 0
                        ? 'text-amber-400'
                        : 'text-sky-400'
                    }
                  >
                    ATM IV Δ {activeIvBucket.atmIvDelta >= 0 ? '+' : ''}
                    {activeIvBucket.atmIvDelta.toFixed(2)}%
                  </span>{' '}
                  · <span>IV {activeIvBucket.atmIvLevel.toFixed(1)}%</span>
                </div>
              )}
            </div>

            <svg
              viewBox={`0 0 ${ivChart.W} ${ivChart.H}`}
              className="h-[140px] w-full select-none overflow-visible"
              onMouseLeave={() => setHoveredIvIdx(null)}
            >
              <line
                x1={ivChart.padL}
                x2={ivChart.W - ivChart.padR}
                y1={ivChart.padT}
                y2={ivChart.padT}
                stroke={isDark ? '#1e293b' : '#e2e8f0'}
                strokeDasharray="3 3"
              />
              <line
                x1={ivChart.padL}
                x2={ivChart.W - ivChart.padR}
                y1={ivChart.padT + ivChart.plotH}
                y2={ivChart.padT + ivChart.plotH}
                stroke={isDark ? '#1e293b' : '#e2e8f0'}
                strokeDasharray="3 3"
              />
              <line
                x1={ivChart.padL}
                x2={ivChart.W - ivChart.padR}
                y1={ivChart.zeroY}
                y2={ivChart.zeroY}
                stroke={isDark ? '#64748b' : '#94a3b8'}
                strokeWidth={1.2}
              />

              <text
                x={ivChart.padL - 6}
                y={ivChart.padT + 4}
                textAnchor="end"
                fill={isDark ? '#94a3b8' : '#64748b'}
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                +{ivChart.bound.toFixed(2)}%
              </text>
              <text
                x={ivChart.padL - 6}
                y={ivChart.zeroY + 3}
                textAnchor="end"
                fill={isDark ? '#cbd5e1' : '#334155'}
                fontSize="9.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                0
              </text>
              <text
                x={ivChart.padL - 6}
                y={ivChart.padT + ivChart.plotH}
                textAnchor="end"
                fill={isDark ? '#94a3b8' : '#64748b'}
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                -{ivChart.bound.toFixed(2)}%
              </text>

              {ivChart.buckets.map((b, i) => {
                const centerX = ivChart.padL + (i + 0.5) * ivChart.slotW;
                const ceY = ivChart.yFor(b.ceIvDelta);
                const peY = ivChart.yFor(b.peIvDelta);
                const ceTop = Math.min(ceY, ivChart.zeroY);
                const ceH = Math.max(1.5, Math.abs(ceY - ivChart.zeroY));
                const peTop = Math.min(peY, ivChart.zeroY);
                const peH = Math.max(1.5, Math.abs(peY - ivChart.zeroY));
                const isHovered = hoveredIvIdx === i;

                return (
                  <g key={`iv-${b.bucketSec}-${i}`}>
                    {isHovered && (
                      <rect
                        x={centerX - ivChart.slotW * 0.45}
                        y={ivChart.padT}
                        width={ivChart.slotW * 0.9}
                        height={ivChart.plotH}
                        fill={isDark ? '#1e293b' : '#e2e8f0'}
                        fillOpacity={0.45}
                        rx={2}
                      />
                    )}
                    <rect
                      x={centerX - ivChart.barW - ivChart.barGap}
                      y={ceTop}
                      width={ivChart.barW}
                      height={ceH}
                      rx={ivChart.barW >= 3 ? 1.5 : 0.75}
                      fill={b.ceIvDelta >= 0 ? '#f59e0b' : '#38bdf8'}
                      fillOpacity={0.9}
                    />
                    <rect
                      x={centerX + ivChart.barGap}
                      y={peTop}
                      width={ivChart.barW}
                      height={peH}
                      rx={ivChart.barW >= 3 ? 1.5 : 0.75}
                      fill={b.peIvDelta >= 0 ? '#fb923c' : '#0ea5e9'}
                      fillOpacity={0.78}
                    />
                    {(ivChart.buckets.length <= 8 ||
                      i === 0 ||
                      i === Math.floor((ivChart.buckets.length - 1) * 0.25) ||
                      i === Math.floor((ivChart.buckets.length - 1) * 0.5) ||
                      i === Math.floor((ivChart.buckets.length - 1) * 0.75) ||
                      i === ivChart.buckets.length - 1) && (
                      <text
                        x={centerX}
                        y={ivChart.H - 6}
                        textAnchor="middle"
                        fill={isDark ? '#64748b' : '#94a3b8'}
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {b.label}
                      </text>
                    )}
                    <rect
                      x={centerX - ivChart.slotW * 0.5}
                      y={ivChart.padT}
                      width={ivChart.slotW}
                      height={ivChart.plotH}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIvIdx(i)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* SECTION 3: Top 15 Heavyweights Weight & Impact Breakdown */}
        <section
          aria-label="Top 15 Heavyweights Breakdown"
          className={`rounded-md border ${
            isDark
              ? 'border-slate-800 bg-[#111620]'
              : 'border-slate-200 bg-white'
          }`}
        >
          <button
            type="button"
            onClick={() => setShowAllConstituents((v) => !v)}
            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-bold transition-colors ${
              isDark ? 'hover:bg-[#171d29]' : 'hover:bg-slate-50'
            }`}
          >
            <span>Top 15 {indexSymbol} Heavyweights Contribution</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-normal text-slate-400">
              <span>
                {summary.constituents.reduce((s, r) => s + r.weightPct, 0).toFixed(1)}%
                Index Wt
              </span>
              {showAllConstituents ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </button>

          {showAllConstituents && (
            <div className="-mx-2 overflow-x-auto border-t border-slate-500/15 px-2 sm:mx-0 sm:px-0">
              <table className="w-full min-w-[440px] text-[11px]">
                <thead>
                  <tr
                    className={`border-b text-[10px] ${
                      isDark
                        ? 'border-slate-800 text-slate-400'
                        : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <th className="px-2.5 py-1.5 text-left font-semibold">Stock</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Wt%</th>
                    <th className="px-2 py-1.5 text-right font-semibold">LTP</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Move</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">
                      Pts Impact
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-500/10">
                  {summary.constituents.map((row) => {
                    const isUp = row.contributionPts >= 0;
                    const barRatio = Math.min(
                      100,
                      (Math.abs(row.contributionPts) / maxConstituentAbsPts) * 100
                    );
                    return (
                      <tr
                        key={row.symbol}
                        className={
                          isDark ? 'hover:bg-[#171e2b]' : 'hover:bg-slate-50'
                        }
                      >
                        <td className="px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-500">
                              {String(row.rank).padStart(2, '0')}
                            </span>
                            <span className="font-semibold">{row.symbol}</span>
                            <span
                              className={`text-[9.5px] ${
                                isDark ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              {row.source === 'LIVE' ? 'Live' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-400">
                          {row.weightPct.toFixed(1)}%
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums">
                          {row.ltp.toLocaleString('en-IN', {
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td
                          className={`px-2 py-1.5 text-right font-mono tabular-nums ${
                            row.chgPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'
                          }`}
                        >
                          {row.chgPct >= 0 ? '+' : ''}
                          {row.chgPct.toFixed(2)}%
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono tabular-nums">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <div
                              className={`hidden sm:block h-1.5 w-12 overflow-hidden rounded-xs ${
                                isDark ? 'bg-slate-800' : 'bg-slate-200'
                              }`}
                            >
                              <div
                                style={{ width: `${barRatio}%` }}
                                className={`h-full ${
                                  isUp ? 'bg-[#089981]' : 'bg-[#F23645]'
                                }`}
                              />
                            </div>
                            <span
                              className={`inline-flex items-center gap-0.5 font-bold ${
                                isUp ? 'text-[#089981]' : 'text-[#F23645]'
                              }`}
                            >
                              {isUp ? (
                                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
                              )}
                              {isUp ? '+' : ''}
                              {row.contributionPts.toFixed(1)}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
