import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IChartApi, ISeriesApi } from 'lightweight-charts';
import { CandleBar, ChartThemeMode } from '../utils/chartEngine';
import {
  DetectedChartPattern,
  detectChartSwingPattern,
} from '../utils/chartPatterns';

interface ChartPatternOverlayProps {
  chartRef: React.MutableRefObject<IChartApi | null>;
  seriesRef: React.MutableRefObject<ISeriesApi<'Candlestick'> | null>;
  seriesKey: string;
  bars: CandleBar[];
  layoutTick: number;
  priceScaleWidth: number;
  visible: boolean;
  theme: ChartThemeMode;
}

interface ProjectedPoint {
  x: number;
  y: number;
  role: 'PEAK' | 'TROUGH' | 'NECK' | 'BREAKOUT';
  label?: string;
  price: number;
}

export const ChartPatternOverlay: React.FC<ChartPatternOverlayProps> = ({
  chartRef,
  seriesRef,
  seriesKey,
  bars,
  layoutTick,
  priceScaleWidth,
  visible,
  theme,
}) => {
  const isDark = theme === 'dark';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rafTick, setRafTick] = useState(0);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Re-project after lightweight-charts commits fitContent / setData
  useEffect(() => {
    if (!visible || bars.length === 0) return;
    const id = window.requestAnimationFrame(() => {
      const el = containerRef.current;
      if (el) {
        setBoxSize({ width: el.clientWidth, height: el.clientHeight });
      }
      setRafTick((t) => (t + 1) % 1000000);
    });
    return () => window.cancelAnimationFrame(id);
  }, [visible, bars, seriesKey, layoutTick, priceScaleWidth]);

  const projection = useMemo<{
    pattern: DetectedChartPattern;
    projected: ProjectedPoint[];
    neckY: number | null;
    neckStartX: number;
    neckEndX: number;
    width: number;
    height: number;
  } | null>(() => {
    void rafTick;
    void layoutTick;
    if (!visible || bars.length < 12) return null;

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

    const pattern = detectChartSwingPattern(bars, visibleRange);
    if (!pattern || pattern.points.length < 2) return null;

    const projected: ProjectedPoint[] = [];
    for (const pt of pattern.points) {
      try {
        const x = chart.timeScale().logicalToCoordinate(pt.index as never);
        const y = series.priceToCoordinate(pt.price);
        if (
          x !== null &&
          y !== null &&
          Number.isFinite(x) &&
          Number.isFinite(y)
        ) {
          projected.push({
            x: Number(x),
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

    if (projected.length < 2) return null;

    let neckY: number | null = null;
    let neckStartX = projected[0].x;
    let neckEndX = projected[projected.length - 1].x;

    if (typeof pattern.necklinePrice === 'number') {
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

    return {
      pattern,
      projected,
      neckY,
      neckStartX,
      neckEndX,
      width,
      height,
    };
  }, [
    visible,
    bars,
    chartRef,
    seriesRef,
    layoutTick,
    rafTick,
    boxSize.width,
    boxSize.height,
  ]);

  if (!visible || !projection) {
    return (
      <div
        ref={containerRef}
        aria-hidden="true"
        style={{ right: `${priceScaleWidth}px`, bottom: '28px' }}
        className="pointer-events-none absolute left-0 top-0 z-[6] overflow-hidden"
      />
    );
  }

  const { pattern, projected, neckY, neckStartX, neckEndX, width, height } =
    projection;

  const isWM =
    pattern.kind === 'W_PATTERN' || pattern.kind === 'M_PATTERN';

  const swingStroke =
    pattern.kind === 'W_PATTERN'
      ? '#089981'
      : pattern.kind === 'M_PATTERN'
      ? '#F23645'
      : isDark
      ? 'rgba(56, 189, 248, 0.72)'
      : 'rgba(37, 99, 235, 0.68)';

  const necklineStroke =
    pattern.kind === 'W_PATTERN'
      ? '#089981'
      : pattern.kind === 'M_PATTERN'
      ? '#F23645'
      : swingStroke;

  const haloStroke = isDark
    ? 'rgba(13, 17, 23, 0.85)'
    : 'rgba(255, 255, 255, 0.88)';
  const polylinePoints = projected
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const hasNeckline =
    isWM && neckY !== null && typeof pattern.necklinePrice === 'number';
  const neckTagText = hasNeckline
    ? `${pattern.levelLabel ?? pattern.title} · ${pattern.necklinePrice!.toLocaleString(
        'en-IN',
        {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }
      )}`
    : '';

  // Anchor neckline label near the center-to-breakout segment without extending the neckline line past breakout
  const badgeTop =
    neckY !== null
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
        {/* Horizontal Neckline strictly from Center Neckline Peak/Trough to Breakout/Breakdown Candle */}
        {hasNeckline && neckY !== null && neckEndX > neckStartX && (
          <>
            <line
              x1={neckStartX}
              y1={neckY}
              x2={neckEndX}
              y2={neckY}
              stroke={haloStroke}
              strokeWidth={3.5}
              strokeDasharray="5 3"
            />
            <line
              x1={neckStartX}
              y1={neckY}
              x2={neckEndX}
              y2={neckY}
              stroke={necklineStroke}
              strokeWidth={1.85}
              strokeDasharray="5 3"
            />
          </>
        )}

        {/* W / M 5-Point Swing Polyline */}
        <polyline
          fill="none"
          stroke={haloStroke}
          strokeWidth={isWM ? 4.2 : 3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
        <polyline
          fill="none"
          stroke={swingStroke}
          strokeWidth={isWM ? 2.25 : 1.65}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />

        {/* Peak, Trough, Neckline & Exact Breakout/Breakdown Markers */}
        {projected.map((pt, idx) => {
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
            (p) => Math.abs(labelX - p.x) < 42 && Math.abs(labelY - p.y) < 13
          );
          const showLabel = Boolean(pt.label) && (isWM || !collides);
          if (showLabel) {
            placedLabels.push({ x: labelX, y: labelY });
          }

          return (
            <g key={`pat-pt-${idx}`}>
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
