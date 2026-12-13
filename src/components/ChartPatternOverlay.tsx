import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IChartApi, ISeriesApi } from 'lightweight-charts';
import {
  CandleBar,
  CandleTimeframe,
  ChartThemeMode,
  getBarChartTime,
} from '../utils/chartEngine';
import {
  AutoTrendChannel,
  AutoTrendlineSegment,
  DetectedChartPattern,
  detectAutoTrendChannel,
  detectChartSwingPattern,
} from '../utils/chartPatterns';

interface ChartPatternOverlayProps {
  chartRef: React.MutableRefObject<IChartApi | null>;
  seriesRef: React.MutableRefObject<ISeriesApi<'Candlestick'> | null>;
  seriesKey: string;
  timeframe: CandleTimeframe;
  bars: CandleBar[];
  layoutTick: number;
  priceScaleWidth: number;
  visible: boolean;
  showTrendChannel?: boolean;
  theme: ChartThemeMode;
}

interface ProjectedPoint {
  x: number;
  y: number;
  role: 'PEAK' | 'TROUGH' | 'NECK' | 'BREAKOUT';
  label?: string;
  price: number;
}

interface ProjectedTrendSegment {
  kind: 'RESISTANCE' | 'SUPPORT';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  anchor2X: number;
  anchor2Y: number;
  startPrice: number;
  endPrice: number;
}

function projectBarX(
  chart: IChartApi,
  bars: CandleBar[],
  timeframe: CandleTimeframe,
  index: number,
  timeSec?: number,
  timeKey?: string
): number | null {
  try {
    let bar = bars[index];
    if (
      !bar ||
      (timeKey && bar.timeKey !== timeKey) ||
      (typeof timeSec === 'number' && bar.timeSec !== timeSec)
    ) {
      const byKey = timeKey ? bars.find((b) => b.timeKey === timeKey) : undefined;
      const bySec =
        !byKey && typeof timeSec === 'number'
          ? bars.find((b) => b.timeSec === timeSec)
          : undefined;
      bar = byKey ?? bySec ?? bar;
    }
    if (bar) {
      const tx = chart.timeScale().timeToCoordinate(getBarChartTime(bar, timeframe));
      if (tx !== null && Number.isFinite(tx)) {
        return Number(tx);
      }
    }
    const lx = chart.timeScale().logicalToCoordinate(index as never);
    return lx !== null && Number.isFinite(lx) ? Number(lx) : null;
  } catch {
    return null;
  }
}

export const ChartPatternOverlay: React.FC<ChartPatternOverlayProps> = ({
  chartRef,
  seriesRef,
  seriesKey,
  timeframe,
  bars,
  layoutTick,
  priceScaleWidth,
  visible,
  showTrendChannel = true,
  theme,
}) => {
  const isDark = theme === 'dark';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rafTick, setRafTick] = useState(0);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Subscribe directly to timeScale range changes so pan/zoom/fitContent re-projects immediately
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const handleRange = () => {
      setRafTick((t) => (t + 1) % 1000000);
    };
    try {
      chart.timeScale().subscribeVisibleLogicalRangeChange(handleRange);
      return () => {
        try {
          chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleRange);
        } catch {
          // ignore teardown errors
        }
      };
    } catch {
      return undefined;
    }
  }, [chartRef, seriesKey, layoutTick]);

  // Double-RAF after setData / fitContent so rightPriceScale & timeScale finish settling on timeframe switch
  useEffect(() => {
    if ((!visible && !showTrendChannel) || bars.length === 0) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      const el = containerRef.current;
      if (el) {
        setBoxSize({ width: el.clientWidth, height: el.clientHeight });
      }
      setRafTick((t) => (t + 1) % 1000000);
      raf2 = window.requestAnimationFrame(() => {
        setRafTick((t) => (t + 1) % 1000000);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [visible, showTrendChannel, bars, seriesKey, timeframe, layoutTick, priceScaleWidth]);

  const projection = useMemo<{
    pattern: DetectedChartPattern | null;
    projected: ProjectedPoint[];
    neckY: number | null;
    neckStartX: number;
    neckEndX: number;
    trendChannel: AutoTrendChannel | null;
    resistanceLine: ProjectedTrendSegment | null;
    supportLine: ProjectedTrendSegment | null;
    width: number;
    height: number;
  } | null>(() => {
    void rafTick;
    void layoutTick;
    void seriesKey;
    if ((!visible && !showTrendChannel) || bars.length < 6) return null;

    const chart = chartRef.current;
    const series = seriesRef.current;
    const el = containerRef.current;
    if (!chart || !series || !el) return null;

    const width = el.clientWidth || boxSize.width;
    const height = el.clientHeight || boxSize.height;
    if (width <= 20 || height <= 20) return null;

    let visibleRange: { from: number; to: number } | null = null;
    try {
      const lr = chart.timeScale().getVisibleLogicalRange();
      if (lr && Number.isFinite(lr.from) && Number.isFinite(lr.to)) {
        visibleRange = { from: Number(lr.from), to: Number(lr.to) };
      }
    } catch {
      visibleRange = null;
    }

    const pattern = visible ? detectChartSwingPattern(bars, visibleRange) : null;
    const projected: ProjectedPoint[] = [];

    if (pattern && pattern.points.length >= 2) {
      for (const pt of pattern.points) {
        try {
          const x = projectBarX(
            chart,
            bars,
            timeframe,
            pt.index,
            pt.timeSec,
            pt.timeKey
          );
          const y = series.priceToCoordinate(pt.price);
          if (
            x !== null &&
            y !== null &&
            Number.isFinite(x) &&
            Number.isFinite(y)
          ) {
            projected.push({
              x,
              y: Number(y),
              role: pt.role,
              label: pt.label,
              price: pt.price,
            });
          }
        } catch {
          // ignore coordinate projection errors during transitions
        }
      }
    }

    let neckY: number | null = null;
    let neckStartX = projected[0]?.x ?? 0;
    let neckEndX = projected[projected.length - 1]?.x ?? 0;

    if (
      pattern &&
      projected.length >= 2 &&
      typeof pattern.necklinePrice === 'number'
    ) {
      try {
        const y = series.priceToCoordinate(pattern.necklinePrice);
        if (y !== null && Number.isFinite(y)) {
          const numY = Number(y);
          if (numY >= 4 && numY <= height - 4) {
            neckY = numY;
          }
        }
        const neckPt = projected.find((p) => p.role === 'NECK');
        const breakPt =
          projected.find((p) => p.role === 'BREAKOUT') ??
          projected[projected.length - 1];
        const rawStartX = neckPt ? neckPt.x : projected[0].x;
        const rawEndX = breakPt.x;
        neckStartX = Math.max(0, Math.min(width, rawStartX));
        neckEndX = Math.max(neckStartX, Math.min(width, rawEndX));
      } catch {
        neckY = null;
      }
    }

    const projectTrendSegment = (
      seg: AutoTrendlineSegment | null
    ): ProjectedTrendSegment | null => {
      if (!seg) return null;
      try {
        const x1 = projectBarX(
          chart,
          bars,
          timeframe,
          seg.start.index,
          seg.start.timeSec,
          seg.start.timeKey
        );
        const y1 = series.priceToCoordinate(seg.start.price);
        const anchor2X = projectBarX(
          chart,
          bars,
          timeframe,
          seg.anchor2.index,
          seg.anchor2.timeSec,
          seg.anchor2.timeKey
        );
        const anchor2Y = series.priceToCoordinate(seg.anchor2.price);
        const x2 = projectBarX(
          chart,
          bars,
          timeframe,
          seg.endIndex,
          seg.endTimeSec,
          seg.endTimeKey
        );
        const y2 = series.priceToCoordinate(seg.endPrice);

        if (
          x1 === null ||
          y1 === null ||
          anchor2X === null ||
          anchor2Y === null ||
          x2 === null ||
          y2 === null ||
          !Number.isFinite(y1) ||
          !Number.isFinite(anchor2Y) ||
          !Number.isFinite(y2)
        ) {
          return null;
        }
        return {
          kind: seg.kind,
          x1,
          y1: Number(y1),
          x2,
          y2: Number(y2),
          anchor2X,
          anchor2Y: Number(anchor2Y),
          startPrice: seg.start.price,
          endPrice: seg.endPrice,
        };
      } catch {
        return null;
      }
    };

    const trendChannel = showTrendChannel
      ? detectAutoTrendChannel(bars, visibleRange)
      : null;
    const resistanceLine = projectTrendSegment(trendChannel?.resistance ?? null);
    const supportLine = projectTrendSegment(trendChannel?.support ?? null);

    if (projected.length < 2 && !resistanceLine && !supportLine) {
      return null;
    }

    return {
      pattern: projected.length >= 2 ? pattern : null,
      projected,
      neckY,
      neckStartX,
      neckEndX,
      trendChannel,
      resistanceLine,
      supportLine,
      width,
      height,
    };
  }, [
    visible,
    showTrendChannel,
    bars,
    seriesKey,
    timeframe,
    chartRef,
    seriesRef,
    layoutTick,
    rafTick,
    boxSize.width,
    boxSize.height,
  ]);

  if ((!visible && !showTrendChannel) || !projection) {
    return (
      <div
        ref={containerRef}
        aria-hidden="true"
        style={{ right: `${priceScaleWidth}px`, bottom: '28px' }}
        className="pointer-events-none absolute left-0 top-0 z-[6] overflow-hidden"
      />
    );
  }

  const {
    pattern,
    projected,
    neckY,
    neckStartX,
    neckEndX,
    resistanceLine,
    supportLine,
    width,
    height,
  } = projection;

  const isWM =
    pattern?.kind === 'W_PATTERN' || pattern?.kind === 'M_PATTERN';

  const swingStroke =
    pattern?.kind === 'W_PATTERN'
      ? '#089981'
      : pattern?.kind === 'M_PATTERN'
      ? '#F23645'
      : isDark
      ? 'rgba(56, 189, 248, 0.72)'
      : 'rgba(37, 99, 235, 0.68)';

  const necklineStroke =
    pattern?.kind === 'W_PATTERN'
      ? '#089981'
      : pattern?.kind === 'M_PATTERN'
      ? '#F23645'
      : swingStroke;

  const haloStroke = isDark
    ? 'rgba(13, 17, 23, 0.85)'
    : 'rgba(255, 255, 255, 0.88)';
  const polylinePoints = projected
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const hasNeckline =
    Boolean(isWM && neckY !== null && typeof pattern?.necklinePrice === 'number');
  const neckTagText =
    hasNeckline && pattern?.necklinePrice !== undefined
      ? `${pattern.levelLabel ?? pattern.title} · ${pattern.necklinePrice.toLocaleString(
          'en-IN',
          {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }
        )}`
      : '';

  const badgeTop =
    neckY !== null && pattern
      ? pattern.kind === 'W_PATTERN'
        ? neckY > 30
          ? neckY - 25
          : neckY + 7
        : neckY < height - 30
        ? neckY + 7
        : neckY - 25
      : 0;
  const approxBadgeWidth = 156;
  const badgeLeft = clampX(
    neckEndX + 10 <= width - approxBadgeWidth
      ? neckEndX + 10
      : Math.max(6, neckStartX),
    6,
    Math.max(6, width - approxBadgeWidth - 6)
  );

  const placedLabels: Array<{ x: number; y: number }> = [];

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{ right: `${priceScaleWidth}px`, bottom: '28px' }}
      className="pointer-events-none absolute left-0 top-0 z-[6] overflow-hidden select-none"
    >
      <svg width={width} height={height} className="block h-full w-full">
        {/* Subtle Candle-Anchored Channel Fill when both Resistance & Support Swing Lines exist */}
        {resistanceLine && supportLine && (
          <polygon
            points={`${resistanceLine.x1.toFixed(1)},${resistanceLine.y1.toFixed(
              1
            )} ${resistanceLine.x2.toFixed(1)},${resistanceLine.y2.toFixed(
              1
            )} ${supportLine.x2.toFixed(1)},${supportLine.y2.toFixed(
              1
            )} ${supportLine.x1.toFixed(1)},${supportLine.y1.toFixed(1)}`}
            fill={isDark ? 'rgba(56, 189, 248, 0.035)' : 'rgba(37, 99, 235, 0.03)'}
          />
        )}

        {/* Auto Resistance Trendline Snapped to Exact Swing Highs */}
        {resistanceLine && (
          <g>
            <line
              x1={resistanceLine.x1}
              y1={resistanceLine.y1}
              x2={resistanceLine.x2}
              y2={resistanceLine.y2}
              stroke={haloStroke}
              strokeWidth={2.4}
              strokeDasharray="5 3"
            />
            <line
              x1={resistanceLine.x1}
              y1={resistanceLine.y1}
              x2={resistanceLine.x2}
              y2={resistanceLine.y2}
              stroke="#F23645"
              strokeOpacity={0.82}
              strokeWidth={1.35}
              strokeDasharray="5 3"
            />
            <circle
              cx={resistanceLine.x1}
              cy={resistanceLine.y1}
              r={2.8}
              fill="#F23645"
              stroke={isDark ? '#0d1117' : '#ffffff'}
              strokeWidth={1.1}
            />
            <circle
              cx={resistanceLine.anchor2X}
              cy={resistanceLine.anchor2Y}
              r={2.8}
              fill="#F23645"
              stroke={isDark ? '#0d1117' : '#ffffff'}
              strokeWidth={1.1}
            />
          </g>
        )}

        {/* Auto Support Trendline Snapped to Exact Swing Lows */}
        {supportLine && (
          <g>
            <line
              x1={supportLine.x1}
              y1={supportLine.y1}
              x2={supportLine.x2}
              y2={supportLine.y2}
              stroke={haloStroke}
              strokeWidth={2.4}
              strokeDasharray="5 3"
            />
            <line
              x1={supportLine.x1}
              y1={supportLine.y1}
              x2={supportLine.x2}
              y2={supportLine.y2}
              stroke="#089981"
              strokeOpacity={0.85}
              strokeWidth={1.35}
              strokeDasharray="5 3"
            />
            <circle
              cx={supportLine.x1}
              cy={supportLine.y1}
              r={2.8}
              fill="#089981"
              stroke={isDark ? '#0d1117' : '#ffffff'}
              strokeWidth={1.1}
            />
            <circle
              cx={supportLine.anchor2X}
              cy={supportLine.anchor2Y}
              r={2.8}
              fill="#089981"
              stroke={isDark ? '#0d1117' : '#ffffff'}
              strokeWidth={1.1}
            />
          </g>
        )}

        {/* Horizontal Neckline strictly from Center Neckline Peak/Trough to Breakout/Breakdown Candle */}
        {hasNeckline && neckY !== null && neckEndX > neckStartX && (
          <>
            <line
              x1={neckStartX}
              y1={neckY}
              x2={neckEndX}
              y2={neckY}
              stroke={haloStroke}
              strokeWidth={2.8}
              strokeDasharray="5 3"
            />
            <line
              x1={neckStartX}
              y1={neckY}
              x2={neckEndX}
              y2={neckY}
              stroke={necklineStroke}
              strokeWidth={1.6}
              strokeDasharray="5 3"
            />
          </>
        )}

        {/* W / M or Recent Swing H/L Polyline */}
        {pattern && projected.length >= 2 && (
          <>
            <polyline
              fill="none"
              stroke={haloStroke}
              strokeWidth={isWM ? 3.2 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
            <polyline
              fill="none"
              stroke={swingStroke}
              strokeWidth={isWM ? 1.85 : 1.35}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
          </>
        )}

        {/* Peak (H), Trough (L), Neckline & Exact Breakout/Breakdown Markers */}
        {pattern &&
          projected.map((pt, idx) => {
            const isNeck = pt.role === 'NECK';
            const isBreak = pt.role === 'BREAKOUT';
            const nodeColor =
              isNeck || isBreak ? necklineStroke : swingStroke;
            const isTopNode =
              pt.role === 'PEAK' ||
              (isNeck && pattern.kind === 'W_PATTERN') ||
              (isBreak && pattern.kind === 'W_PATTERN');

            const labelX = clampX(pt.x, 26, Math.max(26, width - 26));
            let labelY = isTopNode
              ? Math.max(12, pt.y - 9)
              : Math.min(height - 7, pt.y + 14);

            if (isBreak && isWM && hasNeckline && neckY !== null) {
              labelY =
                pattern.kind === 'W_PATTERN'
                  ? Math.max(12, pt.y - 11)
                  : Math.min(height - 7, pt.y + 15);
            }

            const collides = placedLabels.some(
              (p) => Math.abs(labelX - p.x) < 48 && Math.abs(labelY - p.y) < 16
            );
            const showLabel = Boolean(pt.label) && (isWM || !collides);
            if (showLabel) {
              placedLabels.push({ x: labelX, y: labelY });
            }

            return (
              <g key={`pat-pt-${seriesKey}-${idx}`}>
                {isBreak && isWM && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={7}
                    fill="none"
                    stroke={nodeColor}
                    strokeWidth={1.3}
                    strokeOpacity={0.55}
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isNeck || isBreak ? 4.2 : 3.4}
                  fill={nodeColor}
                  stroke={isDark ? '#0d1117' : '#ffffff'}
                  strokeWidth={1.5}
                />
                {showLabel && pt.label && (
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={nodeColor}
                    stroke={haloStroke}
                    strokeWidth={2.5}
                    paintOrder="stroke"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
      </svg>

      {/* Clean Breakout / Neckline Label anchored right beside exact breakout candle */}
      {hasNeckline && neckY !== null && (
        <div
          style={{
            top: `${Math.max(4, Math.min(height - 22, badgeTop))}px`,
            left: `${badgeLeft}px`,
            borderColor: necklineStroke,
          }}
          className={`absolute inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-xs ${
            isDark
              ? 'bg-[#0d1117]/90 text-slate-100'
              : 'bg-white/92 text-slate-900'
          }`}
        >
          <span
            style={{ backgroundColor: necklineStroke }}
            className="h-1.5 w-1.5 rounded-full"
          />
          <span>{neckTagText}</span>
        </div>
      )}
    </div>
  );
};

function clampX(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

