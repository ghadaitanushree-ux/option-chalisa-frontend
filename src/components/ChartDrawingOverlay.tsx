import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Maximize2,
  Minus,
  Pencil,
  Ruler,
  Square,
  Trash2,
  TrendingUp,
  Type,
  Unlock,
} from 'lucide-react';
import { IChartApi, ISeriesApi } from 'lightweight-charts';
import {
  CandleBar,
  CandleTimeframe,
  ChartThemeMode,
  getBarChartTime,
} from '../utils/chartEngine';

export type DrawingTool =
  | 'CROSSHAIR'
  | 'TRENDLINE'
  | 'CHANNEL'
  | 'HORIZONTAL'
  | 'RAY'
  | 'RECTANGLE'
  | 'MEASURE'
  | 'BRUSH'
  | 'TEXT'
  | 'FIB';

export type DrawingLineStyle = 'solid' | 'dashed' | 'dotted';

export interface ChartAnchor {
  logical: number;
  price: number;
  timeSec?: number;
  timeKey?: string;
}

export interface DrawingStyleProps {
  color?: string;
  lineWidth?: 1 | 2 | 3 | 4;
  lineStyle?: DrawingLineStyle;
  label?: string;
  locked?: boolean;
}

export type ChartAnnotation = DrawingStyleProps &
  (
    | { id: string; kind: 'TRENDLINE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'RAY'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'HORIZONTAL'; price: number }
    | { id: string; kind: 'RECTANGLE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'CHANNEL'; p1: ChartAnchor; p2: ChartAnchor; offsetPrice: number }
    | { id: string; kind: 'FIB'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'MEASURE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'BRUSH'; points: ChartAnchor[] }
    | { id: string; kind: 'TEXT'; anchor: ChartAnchor; text: string }
  );

interface DrawingToolbarProps {
  activeTool: DrawingTool;
  onSelectTool: (tool: DrawingTool) => void;
  annotationsCount: number;
  magnetEnabled: boolean;
  onToggleMagnet: () => void;
  lockAll: boolean;
  onToggleLockAll: () => void;
  hideDrawings: boolean;
  onToggleHideDrawings: () => void;
  onFitContent: () => void;
  onClearAll: () => void;
  theme?: ChartThemeMode;
}

const ParallelChannelIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="4" y1="15" x2="18" y2="5" />
    <line x1="6" y1="20" x2="20" y2="10" />
    <circle cx="4" cy="15" r="1.4" fill="currentColor" />
    <circle cx="18" cy="5" r="1.4" fill="currentColor" />
  </svg>
);

const TOOL_ITEMS: {
  id: DrawingTool;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'CROSSHAIR', label: 'Select / Crosshair', icon: Crosshair },
  { id: 'TRENDLINE', label: 'Trendline', icon: TrendingUp },
  { id: 'CHANNEL', label: 'Parallel Channel', icon: ParallelChannelIcon },
  { id: 'HORIZONTAL', label: 'Horizontal Line (S/R)', icon: Minus },
  { id: 'RAY', label: 'Ray', icon: ArrowUpRight },
  { id: 'RECTANGLE', label: 'Zone / Rectangle', icon: Square },
  { id: 'MEASURE', label: 'Price & Bar Measure', icon: Ruler },
  { id: 'BRUSH', label: 'Brush / Freehand', icon: Pencil },
  { id: 'TEXT', label: 'Text Note', icon: Type },
];

export const DrawingToolbar: React.FC<DrawingToolbarProps> = ({
  activeTool,
  onSelectTool,
  annotationsCount,
  magnetEnabled,
  onToggleMagnet,
  lockAll,
  onToggleLockAll,
  hideDrawings,
  onToggleHideDrawings,
  onFitContent,
  onClearAll,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  return (
    <aside
      aria-label="Chart drawing tools"
      className={`flex w-10 shrink-0 flex-col items-center justify-between border-r py-2 select-none ${
        isDark
          ? 'border-slate-800 bg-[#11151d] text-slate-300'
          : 'border-slate-200 bg-white text-slate-700'
      }`}
    >
      <div className="flex flex-col items-center gap-1">
        {TOOL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={active}
              onClick={() => onSelectTool(item.id)}
              className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
                active
                  ? isDark
                    ? 'bg-[#f97316]/20 text-[#fb923c] ring-1 ring-[#f97316]/50'
                    : 'bg-orange-50 text-[#ea580c] ring-1 ring-orange-200'
                  : isDark
                  ? 'text-slate-300 hover:bg-[#1e2532] hover:text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-[15px] w-[15px] stroke-[1.65]" />
            </button>
          );
        })}

        <div
          className={`my-1 h-px w-6 ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}
        />

        <button
          type="button"
          title={magnetEnabled ? 'Magnet Snap: ON (OHLC)' : 'Magnet Snap: OFF'}
          aria-label="Toggle Magnet Snap"
          aria-pressed={magnetEnabled}
          onClick={onToggleMagnet}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
            magnetEnabled
              ? isDark
                ? 'bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/40'
                : 'bg-blue-50 text-blue-600 ring-1 ring-blue-200'
              : isDark
              ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Magnet className="h-[15px] w-[15px] stroke-[1.65]" />
        </button>

        <button
          type="button"
          title={lockAll ? 'Unlock All Drawings' : 'Lock All Drawings'}
          aria-label="Toggle Lock All Drawings"
          aria-pressed={lockAll}
          onClick={onToggleLockAll}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
            lockAll
              ? isDark
                ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/40'
                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
              : isDark
              ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          {lockAll ? (
            <Lock className="h-[14px] w-[14px] stroke-[1.7]" />
          ) : (
            <Unlock className="h-[14px] w-[14px] stroke-[1.7]" />
          )}
        </button>

        <button
          type="button"
          title={hideDrawings ? 'Show Drawings' : 'Hide All Drawings'}
          aria-label="Toggle Hide Drawings"
          aria-pressed={hideDrawings}
          onClick={onToggleHideDrawings}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
            hideDrawings
              ? isDark
                ? 'bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40'
                : 'bg-rose-50 text-rose-600 ring-1 ring-rose-200'
              : isDark
              ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          {hideDrawings ? (
            <EyeOff className="h-[15px] w-[15px] stroke-[1.65]" />
          ) : (
            <Eye className="h-[15px] w-[15px] stroke-[1.65]" />
          )}
        </button>
      </div>

      <div
        className={`flex flex-col items-center gap-1 border-t pt-2 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <button
          type="button"
          title="Zoom Fit Chart"
          aria-label="Zoom Fit Chart"
          onClick={onFitContent}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
            isDark
              ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Maximize2 className="h-[15px] w-[15px] stroke-[1.6]" />
        </button>
        <button
          type="button"
          title={
            annotationsCount > 0
              ? `Clear ${annotationsCount} drawing(s)`
              : 'Clear Drawings'
          }
          aria-label="Clear all drawings"
          onClick={onClearAll}
          disabled={annotationsCount === 0}
          className={`relative flex h-7 w-7 items-center justify-center rounded transition-colors disabled:opacity-35 ${
            isDark
              ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-400'
              : 'text-slate-700 hover:bg-rose-50 hover:text-rose-600'
          }`}
        >
          <Eraser className="h-[15px] w-[15px] stroke-[1.6]" />
          {annotationsCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#f97316] px-0.5 font-mono text-[9px] font-bold text-white">
              {annotationsCount}
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};

interface CanvasLayerProps {
  chartRef: React.MutableRefObject<IChartApi | null>;
  seriesRef: React.MutableRefObject<ISeriesApi<'Candlestick'> | null>;
  seriesKey: string;
  timeframe?: CandleTimeframe;
  bars?: CandleBar[];
  layoutTick?: number;
  activeTool: DrawingTool;
  annotations: ChartAnnotation[];
  selectedId: string | null;
  onSelectAnnotation: (id: string | null) => void;
  onAddAnnotation: (ann: ChartAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<ChartAnnotation>) => void;
  onCloneAnnotation: (id: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onFinishTool: () => void;
  magnetEnabled?: boolean;
  lockAll?: boolean;
  hideDrawings?: boolean;
  theme?: ChartThemeMode;
}

const FIB_LEVELS = [
  { ratio: 0, label: '0%', color: '#64748B' },
  { ratio: 0.382, label: '38.2%', color: '#2563EB' },
  { ratio: 0.5, label: '50%', color: '#0EA5E9' },
  { ratio: 0.618, label: '61.8%', color: '#F97316' },
  { ratio: 1, label: '100%', color: '#64748B' },
];

const COLOR_SWATCHES = [
  { label: 'Green', hex: '#16A34A' },
  { label: 'Red', hex: '#EF4444' },
  { label: 'Orange', hex: '#F97316' },
  { label: 'Blue', hex: '#2563EB' },
  { label: 'Yellow', hex: '#EAB308' },
];

function dashArrayForStyle(style: DrawingLineStyle | undefined): string | undefined {
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '2 3';
  return undefined;
}

function computeAutoChannelOffset(
  p1: ChartAnchor,
  p2: ChartAnchor,
  bars: CandleBar[]
): number {
  const refPrice = Math.max((Math.abs(p1.price) + Math.abs(p2.price)) * 0.5, 1);
  if (bars.length === 0) return Number((refPrice * 0.02).toFixed(2));

  const i1 = Math.max(0, Math.min(bars.length - 1, Math.round(Math.min(p1.logical, p2.logical))));
  const i2 = Math.max(0, Math.min(bars.length - 1, Math.round(Math.max(p1.logical, p2.logical))));
  const span = Math.max(p2.logical - p1.logical, 1e-6);

  let maxAbove = 0;
  let maxBelow = 0;
  for (let i = i1; i <= i2; i++) {
    const baseAtI = p1.price + ((p2.price - p1.price) * (i - p1.logical)) / span;
    const above = bars[i].high - baseAtI;
    const below = baseAtI - bars[i].low;
    if (above > maxAbove) maxAbove = above;
    if (below > maxBelow) maxBelow = below;
  }

  const chosen = maxAbove >= maxBelow ? maxAbove : -maxBelow;
  if (Math.abs(chosen) >= refPrice * 0.002) {
    return Number(chosen.toFixed(2));
  }
  return Number((refPrice * 0.02).toFixed(2));
}

export const ChartDrawingCanvasLayer: React.FC<CanvasLayerProps> = ({
  chartRef,
  seriesRef,
  seriesKey,
  timeframe = '15m',
  bars = [],
  layoutTick = 0,
  activeTool,
  annotations,
  selectedId,
  onSelectAnnotation,
  onAddAnnotation,
  onUpdateAnnotation,
  onCloneAnnotation,
  onDeleteAnnotation,
  onFinishTool,
  magnetEnabled = false,
  lockAll = false,
  hideDrawings = false,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const contrastSwatch = isDark ? '#F8FAFC' : '#111827';
  const swatches = useMemo(
    () => [
      ...COLOR_SWATCHES,
      { label: isDark ? 'White' : 'Black', hex: contrastSwatch },
    ],
    [isDark, contrastSwatch]
  );

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [, setTick] = useState(0);
  const [draftAnchor, setDraftAnchor] = useState<ChartAnchor | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<ChartAnchor | null>(null);
  const [brushPoints, setBrushPoints] = useState<ChartAnchor[]>([]);
  const [textDraft, setTextDraft] = useState<{
    anchor: ChartAnchor;
    x: number;
    y: number;
    value: string;
  } | null>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    handle: 'p1' | 'p2' | 'offset' | 'move';
    startAnchor: ChartAnchor;
    origAnn: ChartAnnotation;
  } | null>(null);

  const barIndexLookup = useMemo(() => {
    const byKey = new Map<string, number>();
    const bySec = new Map<number, number>();
    for (let i = 0; i < bars.length; i++) {
      if (bars[i].timeKey) byKey.set(bars[i].timeKey, i);
      bySec.set(bars[i].timeSec, i);
    }
    return { byKey, bySec };
  }, [bars]);

  // Force SVG re-projection whenever visible time/price range changes
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const handler = () => setTick((t) => (t + 1) % 1000000);
    try {
      chart.timeScale().subscribeVisibleLogicalRangeChange(handler);
      return () => {
        try {
          chart.timeScale().unsubscribeVisibleLogicalRangeChange(handler);
        } catch {
          // ignore if chart already disposed
        }
      };
    } catch {
      return undefined;
    }
  }, [chartRef, seriesKey, layoutTick]);

  // Double-RAF re-project after mount / resize / pan / timeframe switch
  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      setTick((t) => (t + 1) % 1000000);
      raf2 = window.requestAnimationFrame(() => {
        setTick((t) => (t + 1) % 1000000);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [annotations, activeTool, seriesKey, timeframe, bars, layoutTick, hideDrawings]);

  // Reset pending multi-click draft when switching tools, symbol, or timeframe
  useEffect(() => {
    setDraftAnchor(null);
    setHoverAnchor(null);
    setBrushPoints([]);
    setTextDraft(null);
    setDragState(null);
  }, [activeTool, seriesKey]);

  const enrichAnchor = useCallback(
    (logical: number, rawPrice: number, applyMagnet: boolean): ChartAnchor => {
      const roundedIdx = Math.round(logical);
      const inBounds = roundedIdx >= 0 && roundedIdx < bars.length;
      const bar = inBounds ? bars[roundedIdx] : undefined;

      if (!applyMagnet || !bar) {
        return bar
          ? {
              logical,
              price: rawPrice,
              timeSec: bar.timeSec,
              timeKey: bar.timeKey,
            }
          : { logical, price: rawPrice };
      }

      let targetIdx = roundedIdx;
      let targetBar = bar;
      const candidates = [bar.high, bar.low, bar.open, bar.close];
      let best = candidates[0];
      let bestDist = Math.abs(rawPrice - best);
      for (let i = 1; i < candidates.length; i++) {
        const d = Math.abs(rawPrice - candidates[i]);
        if (d < bestDist) {
          best = candidates[i];
          bestDist = d;
        }
      }

      // If a direct ±1 neighbor candle has a local swing high/low closer to pointer, snap cleanly to that pivot wick
      for (let offset = -1; offset <= 1; offset += 2) {
        const nIdx = roundedIdx + offset;
        if (nIdx < 0 || nIdx >= bars.length) continue;
        const nBar = bars[nIdx];
        const extremes = [nBar.high, nBar.low];
        for (const ext of extremes) {
          const d = Math.abs(rawPrice - ext);
          if (d < bestDist * 0.72) {
            best = ext;
            bestDist = d;
            targetIdx = nIdx;
            targetBar = nBar;
          }
        }
      }

      return {
        logical: targetIdx,
        price: best,
        timeSec: targetBar.timeSec,
        timeKey: targetBar.timeKey,
      };
    },
    [bars]
  );

  const pixelToAnchor = useCallback(
    (
      clientX: number,
      clientY: number,
      applyMagnet = true
    ): { anchor: ChartAnchor; x: number; y: number } | null => {
      const svg = svgRef.current;
      const chart = chartRef.current;
      const series = seriesRef.current;
      if (!svg || !chart || !series) return null;

      const rect = svg.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      try {
        const logical = chart.timeScale().coordinateToLogical(x);
        const rawPrice = series.coordinateToPrice(y);
        if (logical === null || rawPrice === null) return null;
        const anchor = enrichAnchor(
          Number(logical),
          Number(rawPrice),
          Boolean(applyMagnet && magnetEnabled)
        );
        return { anchor, x, y };
      } catch {
        return null;
      }
    },
    [chartRef, seriesRef, enrichAnchor, magnetEnabled]
  );

  const resolveAnchorBarIndex = useCallback(
    (anchor: ChartAnchor): number | null => {
      if (anchor.timeKey !== undefined) {
        const idx = barIndexLookup.byKey.get(anchor.timeKey);
        if (idx !== undefined) return idx;
      }
      if (anchor.timeSec !== undefined) {
        const idx = barIndexLookup.bySec.get(anchor.timeSec);
        if (idx !== undefined) return idx;
      }
      return null;
    },
    [barIndexLookup]
  );

  const anchorToPixel = useCallback(
    (anchor: ChartAnchor): { x: number; y: number } | null => {
      const chart = chartRef.current;
      const series = seriesRef.current;
      if (!chart || !series || bars.length === 0) return null;

      try {
        let x: number | null = null;
        const matchedIdx = resolveAnchorBarIndex(anchor);
        if (matchedIdx !== null && bars[matchedIdx]) {
          const tx = chart
            .timeScale()
            .timeToCoordinate(getBarChartTime(bars[matchedIdx], timeframe));
          if (tx !== null && Number.isFinite(tx)) {
            x = Number(tx);
          } else {
            const lx = chart.timeScale().logicalToCoordinate(matchedIdx as never);
            if (lx !== null && Number.isFinite(lx)) x = Number(lx);
          }
        }
        if (x === null) {
          const lx = chart.timeScale().logicalToCoordinate(anchor.logical as never);
          if (lx !== null && Number.isFinite(lx)) {
            x = Number(lx);
          }
        }
        const y = series.priceToCoordinate(anchor.price);
        if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
          return null;
        }
        return { x, y: Number(y) };
      } catch {
        return null;
      }
    },
    [chartRef, seriesRef, bars, timeframe, resolveAnchorBarIndex]
  );

  const priceToY = useCallback(
    (price: number): number | null => {
      const series = seriesRef.current;
      if (!series || bars.length === 0) return null;
      try {
        const y = series.priceToCoordinate(price);
        return y !== null && Number.isFinite(y) ? Number(y) : null;
      } catch {
        return null;
      }
    },
    [seriesRef, bars.length]
  );

  const shiftAnchor = useCallback(
    (origAnchor: ChartAnchor, dLog: number, dPrice: number): ChartAnchor => {
      const nextLogical = origAnchor.logical + dLog;
      const nextPrice = origAnchor.price + dPrice;
      const roundedIdx = Math.round(nextLogical);
      const bar =
        roundedIdx >= 0 && roundedIdx < bars.length ? bars[roundedIdx] : undefined;
      return bar
        ? {
            logical: nextLogical,
            price: nextPrice,
            timeSec: bar.timeSec,
            timeKey: bar.timeKey,
          }
        : { logical: nextLogical, price: nextPrice };
    },
    [bars]
  );

  // Drag handler for selected drawings
  useEffect(() => {
    if (!dragState) return;
    const handleMove = (e: PointerEvent) => {
      const hit = pixelToAnchor(e.clientX, e.clientY, dragState.handle !== 'move');
      if (!hit) return;
      const dLog = hit.anchor.logical - dragState.startAnchor.logical;
      const dPrice = hit.anchor.price - dragState.startAnchor.price;
      const orig = dragState.origAnn;

      if (orig.kind === 'HORIZONTAL') {
        onUpdateAnnotation(orig.id, {
          price: Number(hit.anchor.price.toFixed(2)),
        } as Partial<ChartAnnotation>);
      } else if (orig.kind === 'TEXT') {
        onUpdateAnnotation(orig.id, {
          anchor: shiftAnchor(orig.anchor, dLog, dPrice),
        } as Partial<ChartAnnotation>);
      } else if (orig.kind === 'CHANNEL') {
        if (dragState.handle === 'p1') {
          onUpdateAnnotation(orig.id, { p1: hit.anchor } as Partial<ChartAnnotation>);
        } else if (dragState.handle === 'p2') {
          onUpdateAnnotation(orig.id, { p2: hit.anchor } as Partial<ChartAnnotation>);
        } else if (dragState.handle === 'offset') {
          const midBasePrice = (orig.p1.price + orig.p2.price) * 0.5;
          onUpdateAnnotation(orig.id, {
            offsetPrice: Number((hit.anchor.price - midBasePrice).toFixed(2)),
          } as Partial<ChartAnnotation>);
        } else {
          onUpdateAnnotation(orig.id, {
            p1: shiftAnchor(orig.p1, dLog, dPrice),
            p2: shiftAnchor(orig.p2, dLog, dPrice),
          } as Partial<ChartAnnotation>);
        }
      } else if (
        orig.kind === 'TRENDLINE' ||
        orig.kind === 'RAY' ||
        orig.kind === 'RECTANGLE' ||
        orig.kind === 'MEASURE' ||
        orig.kind === 'FIB'
      ) {
        if (dragState.handle === 'p1') {
          onUpdateAnnotation(orig.id, { p1: hit.anchor } as Partial<ChartAnnotation>);
        } else if (dragState.handle === 'p2') {
          onUpdateAnnotation(orig.id, { p2: hit.anchor } as Partial<ChartAnnotation>);
        } else {
          onUpdateAnnotation(orig.id, {
            p1: shiftAnchor(orig.p1, dLog, dPrice),
            p2: shiftAnchor(orig.p2, dLog, dPrice),
          } as Partial<ChartAnnotation>);
        }
      } else if (orig.kind === 'BRUSH') {
        onUpdateAnnotation(orig.id, {
          points: orig.points.map((pt) => shiftAnchor(pt, dLog, dPrice)),
        } as Partial<ChartAnnotation>);
      }
    };

    const handleUp = () => setDragState(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragState, pixelToAnchor, onUpdateAnnotation, shiftAnchor]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'CROSSHAIR') {
      if (e.target === svgRef.current) {
        onSelectAnnotation(null);
      }
      return;
    }

    const hit = pixelToAnchor(e.clientX, e.clientY, true);
    if (!hit) return;

    const defaultColor =
      activeTool === 'RECTANGLE'
        ? '#F97316'
        : activeTool === 'RAY' || activeTool === 'BRUSH'
        ? '#F97316'
        : '#2563EB';

    if (activeTool === 'HORIZONTAL') {
      const id = `ann-${Date.now()}`;
      onAddAnnotation({
        id,
        kind: 'HORIZONTAL',
        price: Number(hit.anchor.price.toFixed(2)),
        color: '#2563EB',
        lineWidth: 2,
        lineStyle: 'dashed',
      });
      onSelectAnnotation(id);
      onFinishTool();
      return;
    }

    if (activeTool === 'TEXT') {
      setTextDraft({
        anchor: hit.anchor,
        x: hit.x,
        y: hit.y,
        value: '',
      });
      return;
    }

    if (activeTool === 'BRUSH') {
      setBrushPoints([hit.anchor]);
      return;
    }

    if (!draftAnchor) {
      setDraftAnchor(hit.anchor);
      setHoverAnchor(hit.anchor);
    } else {
      const id = `ann-${Date.now()}`;
      if (activeTool === 'TRENDLINE') {
        onAddAnnotation({
          id,
          kind: 'TRENDLINE',
          p1: draftAnchor,
          p2: hit.anchor,
          color: defaultColor,
          lineWidth: 2,
          lineStyle: 'solid',
        });
      } else if (activeTool === 'CHANNEL') {
        onAddAnnotation({
          id,
          kind: 'CHANNEL',
          p1: draftAnchor,
          p2: hit.anchor,
          offsetPrice: computeAutoChannelOffset(draftAnchor, hit.anchor, bars),
          color: '#2563EB',
          lineWidth: 2,
          lineStyle: 'solid',
        });
      } else if (activeTool === 'RAY') {
        onAddAnnotation({
          id,
          kind: 'RAY',
          p1: draftAnchor,
          p2: hit.anchor,
          color: defaultColor,
          lineWidth: 2,
          lineStyle: 'solid',
        });
      } else if (activeTool === 'RECTANGLE') {
        onAddAnnotation({
          id,
          kind: 'RECTANGLE',
          p1: draftAnchor,
          p2: hit.anchor,
          color: '#F97316',
          lineWidth: 2,
          lineStyle: 'solid',
          label: 'Zone',
        });
      } else if (activeTool === 'FIB') {
        onAddAnnotation({
          id,
          kind: 'FIB',
          p1: draftAnchor,
          p2: hit.anchor,
          color: '#2563EB',
          lineWidth: 1,
          lineStyle: 'dashed',
        });
      } else if (activeTool === 'MEASURE') {
        onAddAnnotation({
          id,
          kind: 'MEASURE',
          p1: draftAnchor,
          p2: hit.anchor,
          color: '#16A34A',
          lineWidth: 1,
          lineStyle: 'solid',
        });
      }
      onSelectAnnotation(id);
      setDraftAnchor(null);
      setHoverAnchor(null);
      onFinishTool();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeTool === 'CROSSHAIR') return;
    const hit = pixelToAnchor(e.clientX, e.clientY, true);
    if (!hit) return;

    if (activeTool === 'BRUSH' && brushPoints.length > 0) {
      setBrushPoints((prev) => [...prev, hit.anchor]);
      return;
    }
    if (draftAnchor) {
      setHoverAnchor(hit.anchor);
    }
  };

  const handlePointerUp = () => {
    if (activeTool === 'BRUSH' && brushPoints.length > 1) {
      const id = `ann-${Date.now()}`;
      onAddAnnotation({
        id,
        kind: 'BRUSH',
        points: brushPoints,
        color: '#F97316',
        lineWidth: 2,
        lineStyle: 'solid',
      });
      onSelectAnnotation(id);
      setBrushPoints([]);
      onFinishTool();
    } else if (activeTool === 'BRUSH') {
      setBrushPoints([]);
    }
  };

  const commitTextDraft = () => {
    if (!textDraft) return;
    const trimmed = textDraft.value.trim();
    if (trimmed) {
      const id = `ann-${Date.now()}`;
      onAddAnnotation({
        id,
        kind: 'TEXT',
        anchor: textDraft.anchor,
        text: trimmed,
        label: trimmed,
        color: '#F97316',
        lineWidth: 1,
        lineStyle: 'solid',
      });
      onSelectAnnotation(id);
    }
    setTextDraft(null);
    onFinishTool();
  };

  const startAnnotationDrag = (
    e: React.PointerEvent<SVGElement>,
    ann: ChartAnnotation,
    handle: 'p1' | 'p2' | 'offset' | 'move'
  ) => {
    if (activeTool !== 'CROSSHAIR') return;
    e.stopPropagation();
    onSelectAnnotation(ann.id);
    if (lockAll || ann.locked) return;
    const hit = pixelToAnchor(e.clientX, e.clientY, false);
    if (!hit) return;
    setDragState({
      id: ann.id,
      handle,
      startAnchor: hit.anchor,
      origAnn: ann,
    });
  };

  const previewAnnotation: ChartAnnotation | null = (() => {
    if (bars.length === 0) return null;
    if (activeTool === 'BRUSH' && brushPoints.length > 1) {
      return {
        id: 'preview-brush',
        kind: 'BRUSH',
        points: brushPoints,
        color: '#F97316',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (!draftAnchor || !hoverAnchor) return null;
    if (activeTool === 'TRENDLINE') {
      return {
        id: 'preview',
        kind: 'TRENDLINE',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#2563EB',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'CHANNEL') {
      return {
        id: 'preview',
        kind: 'CHANNEL',
        p1: draftAnchor,
        p2: hoverAnchor,
        offsetPrice: computeAutoChannelOffset(draftAnchor, hoverAnchor, bars),
        color: '#2563EB',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'RAY') {
      return {
        id: 'preview',
        kind: 'RAY',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#F97316',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'RECTANGLE') {
      return {
        id: 'preview',
        kind: 'RECTANGLE',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#F97316',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'FIB') {
      return {
        id: 'preview',
        kind: 'FIB',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#2563EB',
        lineWidth: 1,
        lineStyle: 'dashed',
      };
    }
    if (activeTool === 'MEASURE') {
      return {
        id: 'preview',
        kind: 'MEASURE',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#16A34A',
        lineWidth: 1,
        lineStyle: 'solid',
      };
    }
    return null;
  })();

  const visibleItems =
    bars.length === 0
      ? []
      : hideDrawings
      ? previewAnnotation
        ? [previewAnnotation]
        : []
      : previewAnnotation
      ? [...annotations, previewAnnotation]
      : annotations;

  const svgWidth = svgRef.current?.clientWidth || 1000;
  const svgHeight = svgRef.current?.clientHeight || 500;

  const selectedAnnotation =
    !hideDrawings && selectedId
      ? annotations.find((a) => a.id === selectedId) ?? null
      : null;

  const getAnnotationCenterPixel = (
    ann: ChartAnnotation
  ): { x: number; y: number } | null => {
    if (ann.kind === 'HORIZONTAL') {
      const y = priceToY(ann.price);
      if (y === null) return null;
      return { x: Math.min(svgWidth * 0.45, 260), y };
    }
    if (ann.kind === 'TEXT') {
      return anchorToPixel(ann.anchor);
    }
    if (ann.kind === 'BRUSH') {
      const pts = ann.points
        .map((p) => anchorToPixel(p))
        .filter((p): p is { x: number; y: number } => p !== null);
      if (pts.length === 0) return null;
      const mid = pts[Math.floor(pts.length / 2)];
      return { x: mid.x, y: Math.min(...pts.map((p) => p.y)) };
    }
    if ('p1' in ann && 'p2' in ann) {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      return { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) };
    }
    return null;
  };

  const renderAnnotation = (ann: ChartAnnotation) => {
    const isPreview = ann.id.startsWith('preview');
    const isSelected = !isPreview && ann.id === selectedId;
    const strokeColor = ann.color ?? '#2563EB';
    const strokeWidth = ann.lineWidth ?? 2;
    const dashArray = dashArrayForStyle(ann.lineStyle);
    const interactiveCls =
      !isPreview && activeTool === 'CROSSHAIR'
        ? `pointer-events-auto ${
            lockAll || ann.locked ? 'cursor-pointer' : 'cursor-move'
          }`
        : 'pointer-events-none';

    if (ann.kind === 'HORIZONTAL') {
      const y = priceToY(ann.price);
      if (y === null) return null;
      const textLabel = ann.label?.trim()
        ? `${ann.label.trim()} · ${ann.price.toFixed(2)}`
        : ann.price.toFixed(2);
      const pillW = Math.max(textLabel.length * 6.5 + 16, 66);
      return (
        <g
          key={ann.id}
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <line
            x1={0}
            x2={svgWidth}
            y1={y}
            y2={y}
            stroke="transparent"
            strokeWidth={12}
          />
          <line
            x1={0}
            x2={svgWidth}
            y1={y}
            y2={y}
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 1 : strokeWidth}
            strokeDasharray={dashArray ?? '6 4'}
          />
          <rect
            x={10}
            y={y - 10}
            width={pillW}
            height={19}
            rx={3}
            fill={strokeColor}
            stroke={isSelected ? '#FFFFFF' : 'none'}
            strokeWidth={1.2}
          />
          <text
            x={10 + pillW / 2}
            y={y + 3}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {textLabel}
          </text>
        </g>
      );
    }

    if (ann.kind === 'TRENDLINE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      return (
        <g key={ann.id} className={interactiveCls}>
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="transparent"
            strokeWidth={12}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
            strokeDasharray={dashArray}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          {ann.label && (
            <text
              x={(a.x + b.x) / 2}
              y={(a.y + b.y) / 2 - 7}
              textAnchor="middle"
              fill={strokeColor}
              fontSize="11"
              fontWeight="700"
            >
              {ann.label}
            </text>
          )}
          <circle
            cx={a.x}
            cy={a.y}
            r={isSelected ? 5 : 3.5}
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth={1.8}
            className={
              !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                ? 'cursor-grab'
                : undefined
            }
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
          />
          <circle
            cx={b.x}
            cy={b.y}
            r={isSelected ? 5 : 3.5}
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth={1.8}
            className={
              !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                ? 'cursor-grab'
                : undefined
            }
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'p2')}
          />
        </g>
      );
    }

    if (ann.kind === 'CHANNEL') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      const a2Y = priceToY(ann.p1.price + ann.offsetPrice);
      const b2Y = priceToY(ann.p2.price + ann.offsetPrice);
      if (!a || !b || a2Y === null || b2Y === null) return null;

      const midX = (a.x + b.x) * 0.5;
      const midParallelY = (a2Y + b2Y) * 0.5;
      const midCenterY1 = (a.y + a2Y) * 0.5;
      const midCenterY2 = (b.y + b2Y) * 0.5;

      return (
        <g key={ann.id} className={interactiveCls}>
          <polygon
            points={`${a.x},${a.y} ${b.x},${b.y} ${b.x},${b2Y} ${a.x},${a2Y}`}
            fill={strokeColor}
            fillOpacity={isSelected ? 0.16 : 0.09}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={a.x}
            y1={midCenterY1}
            x2={b.x}
            y2={midCenterY2}
            stroke={strokeColor}
            strokeOpacity={0.45}
            strokeWidth={1}
            strokeDasharray="4 4"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="transparent"
            strokeWidth={10}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
            strokeDasharray={dashArray}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={a.x}
            y1={a2Y}
            x2={b.x}
            y2={b2Y}
            stroke="transparent"
            strokeWidth={10}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'offset')}
          />
          <line
            x1={a.x}
            y1={a2Y}
            x2={b.x}
            y2={b2Y}
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
            strokeDasharray={dashArray}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          {ann.label && (
            <text
              x={midX}
              y={Math.min((a.y + b.y) * 0.5, midParallelY) - 8}
              textAnchor="middle"
              fill={strokeColor}
              fontSize="11"
              fontWeight="700"
            >
              {ann.label}
            </text>
          )}
          <circle
            cx={a.x}
            cy={a.y}
            r={isSelected ? 5 : 3.5}
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth={1.8}
            className={
              !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                ? 'cursor-grab'
                : undefined
            }
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
          />
          <circle
            cx={b.x}
            cy={b.y}
            r={isSelected ? 5 : 3.5}
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth={1.8}
            className={
              !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                ? 'cursor-grab'
                : undefined
            }
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'p2')}
          />
          <circle
            cx={midX}
            cy={midParallelY}
            r={isSelected ? 4.8 : 3.4}
            fill={strokeColor}
            stroke="#FFFFFF"
            strokeWidth={1.5}
            className={
              !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                ? 'cursor-ns-resize'
                : undefined
            }
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'offset')}
          />
        </g>
      );
    }

    if (ann.kind === 'RAY') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const scale = len > 1 ? 2200 / len : 1;
      const endX = a.x + dx * scale;
      const endY = a.y + dy * scale;
      return (
        <g key={ann.id} className={interactiveCls}>
          <line
            x1={a.x}
            y1={a.y}
            x2={endX}
            y2={endY}
            stroke="transparent"
            strokeWidth={12}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={endX}
            y2={endY}
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
            strokeDasharray={dashArray}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          {ann.label && (
            <text
              x={b.x + 8}
              y={b.y - 6}
              fill={strokeColor}
              fontSize="11"
              fontWeight="700"
            >
              {ann.label}
            </text>
          )}
          <circle
            cx={a.x}
            cy={a.y}
            r={isSelected ? 5 : 3.5}
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth={1.8}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
          />
          <circle
            cx={b.x}
            cy={b.y}
            r={isSelected ? 5 : 3.5}
            fill="#FFFFFF"
            stroke={strokeColor}
            strokeWidth={1.8}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'p2')}
          />
        </g>
      );
    }

    if (ann.kind === 'RECTANGLE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.max(Math.abs(b.x - a.x), 4);
      const h = Math.max(Math.abs(b.y - a.y), 4);
      return (
        <g key={ann.id} className={interactiveCls}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={strokeColor}
            fillOpacity={isSelected ? 0.2 : 0.13}
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
            strokeDasharray={dashArray}
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          {ann.label && (
            <text
              x={x + 6}
              y={y + 14}
              fill={strokeColor}
              fontSize="11"
              fontWeight="700"
            >
              {ann.label}
            </text>
          )}
          {isSelected && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p2')}
              />
            </>
          )}
        </g>
      );
    }

    if (ann.kind === 'FIB') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const leftX = Math.min(a.x, b.x);
      const rightX = Math.max(a.x, b.x, leftX + 120);
      const diff = ann.p2.price - ann.p1.price;
      return (
        <g
          key={ann.id}
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          {FIB_LEVELS.map((lvl) => {
            const lvlPrice = ann.p1.price + diff * lvl.ratio;
            const y = priceToY(lvlPrice);
            if (y === null) return null;
            return (
              <g key={lvl.label}>
                <line
                  x1={leftX}
                  x2={rightX}
                  y1={y}
                  y2={y}
                  stroke={lvl.color}
                  strokeWidth={1.2}
                  strokeDasharray="4 2"
                />
                <text
                  x={leftX + 4}
                  y={y - 3}
                  fill={lvl.color}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {lvl.label} ({lvlPrice.toFixed(1)})
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    if (ann.kind === 'MEASURE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.max(Math.abs(b.x - a.x), 4);
      const h = Math.max(Math.abs(b.y - a.y), 4);
      const diff = ann.p2.price - ann.p1.price;
      const pct = ann.p1.price !== 0 ? (diff / ann.p1.price) * 100 : 0;
      const barCount = Math.max(1, Math.round(Math.abs(ann.p2.logical - ann.p1.logical)));
      const isUp = diff >= 0;
      const color = ann.color ?? (isUp ? '#16A34A' : '#EF4444');
      return (
        <g
          key={ann.id}
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={color}
            fillOpacity={0.14}
            stroke={color}
            strokeWidth={isSelected ? 2 : 1.3}
            strokeDasharray={dashArray}
          />
          <rect
            x={x + w / 2 - 80}
            y={y + h / 2 - 12}
            width={160}
            height={24}
            rx={4}
            fill={color}
          />
          <text
            x={x + w / 2}
            y={y + h / 2 + 4}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            {diff >= 0 ? '+' : ''}
            {diff.toFixed(2)} ({pct >= 0 ? '+' : ''}
            {pct.toFixed(2)}%) · {barCount}b
          </text>
        </g>
      );
    }

    if (ann.kind === 'BRUSH') {
      const pts = ann.points
        .map((p) => anchorToPixel(p))
        .filter((p): p is { x: number; y: number } => p !== null);
      if (pts.length < 2) return null;
      const d = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      return (
        <g key={ann.id} className={interactiveCls}>
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={12}
            strokeLinecap="round"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
            strokeDasharray={dashArray}
            strokeLinecap="round"
            strokeLinejoin="round"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
        </g>
      );
    }

    if (ann.kind === 'TEXT') {
      const pos = anchorToPixel(ann.anchor);
      if (!pos) return null;
      const displayText = ann.label?.trim() ? ann.label : ann.text;
      const width = Math.max(displayText.length * 7 + 18, 66);
      const fillColor = ann.color ?? '#0F172A';
      return (
        <g
          key={ann.id}
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <rect
            x={pos.x}
            y={pos.y - 14}
            width={width}
            height={23}
            rx={4}
            fill={fillColor}
            opacity={0.94}
            stroke={isSelected ? '#FFFFFF' : 'none'}
            strokeWidth={1.4}
          />
          <text
            x={pos.x + 9}
            y={pos.y + 1.5}
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="600"
          >
            {displayText}
          </text>
        </g>
      );
    }

    return null;
  };

  const selectedAnchorPos = selectedAnnotation
    ? getAnnotationCenterPixel(selectedAnnotation)
    : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <svg
        ref={svgRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`h-full w-full ${
          activeTool === 'CROSSHAIR'
            ? 'pointer-events-none'
            : 'pointer-events-auto cursor-crosshair'
        }`}
      >
        {visibleItems.map((ann) => renderAnnotation(ann))}
        {!hideDrawings &&
          activeTool !== 'CROSSHAIR' &&
          magnetEnabled &&
          hoverAnchor &&
          !dragState &&
          (() => {
            const snapPos = anchorToPixel(hoverAnchor);
            if (!snapPos) return null;
            return (
              <g className="pointer-events-none">
                <circle
                  cx={snapPos.x}
                  cy={snapPos.y}
                  r={5.5}
                  fill="none"
                  stroke="#f97316"
                  strokeWidth={1.3}
                  strokeOpacity={0.85}
                />
                <circle
                  cx={snapPos.x}
                  cy={snapPos.y}
                  r={2.1}
                  fill="#f97316"
                />
              </g>
            );
          })()}
      </svg>

      {/* Active Drawing Hint */}
      {activeTool !== 'CROSSHAIR' && !textDraft && (
        <div
          className={`pointer-events-none absolute bottom-3 left-3 rounded border px-2.5 py-1 text-[11px] font-semibold shadow-sm ${
            isDark
              ? 'border-[#f97316]/40 bg-[#151a24]/95 text-[#fdba74]'
              : 'border-orange-200 bg-orange-50/95 text-[#c2410c]'
          }`}
        >
          {activeTool === 'HORIZONTAL'
            ? 'Click chart to place Horizontal S/R Line'
            : activeTool === 'TEXT'
            ? 'Click chart to place Text Note'
            : activeTool === 'BRUSH'
            ? 'Click and drag to sketch'
            : draftAnchor
            ? 'Click second point to finish'
            : 'Click start point on chart'}
          {magnetEnabled && ' · Magnet ON'}
        </div>
      )}

      {/* Floating Drawing Edit Toolbar when an annotation is selected */}
      {selectedAnnotation && selectedAnchorPos && activeTool === 'CROSSHAIR' && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: `${Math.max(
              10,
              Math.min(selectedAnchorPos.x - 190, Math.max(svgWidth - 430, 12))
            )}px`,
            top: `${Math.max(
              10,
              Math.min(selectedAnchorPos.y - 48, Math.max(svgHeight - 54, 10))
            )}px`,
          }}
          className={`pointer-events-auto absolute z-30 flex flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5 shadow-xl ${
            isDark
              ? 'border-slate-700 bg-[#151a24]/95 text-slate-100'
              : 'border-slate-200 bg-white/95 text-slate-800'
          }`}
        >
          {/* Color Swatches */}
          <div className="flex items-center gap-1 pr-1">
            {swatches.map((s) => {
              const active =
                (selectedAnnotation.color ?? '#2563EB').toLowerCase() ===
                s.hex.toLowerCase();
              return (
                <button
                  key={s.label}
                  type="button"
                  title={s.label}
                  aria-label={`Color ${s.label}`}
                  onClick={() =>
                    onUpdateAnnotation(selectedAnnotation.id, { color: s.hex })
                  }
                  style={{ backgroundColor: s.hex }}
                  className={`h-4 w-4 rounded-full border transition-transform ${
                    active
                      ? 'scale-110 ring-2 ring-[#f97316] ring-offset-1'
                      : 'border-slate-400/50 hover:scale-110'
                  }`}
                />
              );
            })}
          </div>

          <span
            className={`h-4 w-px ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
          />

          {/* Thickness 1px-4px */}
          <div className="flex items-center gap-0.5">
            {([1, 2, 3, 4] as const).map((w) => {
              const active = (selectedAnnotation.lineWidth ?? 2) === w;
              return (
                <button
                  key={w}
                  type="button"
                  title={`${w}px thickness`}
                  onClick={() =>
                    onUpdateAnnotation(selectedAnnotation.id, { lineWidth: w })
                  }
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                    active
                      ? 'bg-[#f97316] text-white'
                      : isDark
                      ? 'text-slate-300 hover:bg-[#1e2532]'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {w}px
                </button>
              );
            })}
          </div>

          <span
            className={`h-4 w-px ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
          />

          {/* Line Style: Solid / Dashed / Dotted */}
          <div className="flex items-center gap-0.5">
            {(
              [
                ['solid', 'Solid'],
                ['dashed', 'Dash'],
                ['dotted', 'Dot'],
              ] as const
            ).map(([st, lbl]) => {
              const active = (selectedAnnotation.lineStyle ?? 'solid') === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() =>
                    onUpdateAnnotation(selectedAnnotation.id, { lineStyle: st })
                  }
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : isDark
                      ? 'text-slate-300 hover:bg-[#1e2532]'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>

          <span
            className={`h-4 w-px ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
          />

          {/* Label Input */}
          <input
            type="text"
            value={
              selectedAnnotation.kind === 'TEXT'
                ? selectedAnnotation.label ?? selectedAnnotation.text
                : selectedAnnotation.label ?? ''
            }
            onChange={(e) =>
              onUpdateAnnotation(
                selectedAnnotation.id,
                selectedAnnotation.kind === 'TEXT'
                  ? { label: e.target.value, text: e.target.value }
                  : { label: e.target.value }
              )
            }
            placeholder="Label..."
            className={`w-24 rounded border px-1.5 py-0.5 text-[11px] focus:outline-none ${
              isDark
                ? 'border-slate-700 bg-[#0d1117] text-slate-100 focus:border-[#f97316]'
                : 'border-slate-300 bg-white text-slate-900 focus:border-[#f97316]'
            }`}
          />

          {/* Lock / Clone / Delete */}
          <button
            type="button"
            title={selectedAnnotation.locked ? 'Unlock drawing' : 'Lock drawing'}
            aria-label={selectedAnnotation.locked ? 'Unlock drawing' : 'Lock drawing'}
            onClick={() =>
              onUpdateAnnotation(selectedAnnotation.id, {
                locked: !selectedAnnotation.locked,
              })
            }
            className={`rounded p-1 transition-colors ${
              selectedAnnotation.locked
                ? 'bg-amber-500/20 text-amber-500'
                : isDark
                ? 'text-slate-300 hover:bg-[#1e2532]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {selectedAnnotation.locked ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            title="Clone drawing"
            aria-label="Clone drawing"
            onClick={() => onCloneAnnotation(selectedAnnotation.id)}
            className={`rounded p-1 transition-colors ${
              isDark
                ? 'text-slate-300 hover:bg-[#1e2532]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Delete drawing"
            aria-label="Delete drawing"
            onClick={() => onDeleteAnnotation(selectedAnnotation.id)}
            className="rounded p-1 text-rose-500 transition-colors hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Inline Text Note Input Popover */}
      {textDraft && (
        <div
          style={{
            left: Math.max(12, Math.min(textDraft.x, svgWidth - 240)),
            top: Math.max(12, Math.min(textDraft.y, svgHeight - 52)),
          }}
          className={`pointer-events-auto absolute z-30 flex items-center gap-1.5 rounded-lg border p-1.5 shadow-lg ${
            isDark
              ? 'border-slate-700 bg-[#151a24] text-slate-100'
              : 'border-slate-300 bg-white text-slate-900'
          }`}
        >
          <input
            type="text"
            autoFocus
            value={textDraft.value}
            onChange={(e) =>
              setTextDraft((prev) => (prev ? { ...prev, value: e.target.value } : null))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTextDraft();
              if (e.key === 'Escape') {
                setTextDraft(null);
                onFinishTool();
              }
            }}
            placeholder="Note (e.g. Support)"
            className={`w-40 rounded border px-2 py-1 text-xs focus:outline-none ${
              isDark
                ? 'border-slate-700 bg-[#0d1117] text-slate-100 focus:border-[#f97316]'
                : 'border-slate-300 bg-white text-slate-900 focus:border-[#f97316]'
            }`}
          />
          <button
            type="button"
            onClick={commitTextDraft}
            className="rounded bg-[#f97316] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#ea580c]"
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
};
