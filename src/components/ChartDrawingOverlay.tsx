import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Maximize2,
  Pencil,
  Ruler,
  Square,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { IChartApi, ISeriesApi } from 'lightweight-charts';
import {
  ALL_LINE_CHANNEL_TOOLS,
  CandleBar,
  CandleTimeframe,
  ChartThemeMode,
  DRAWING_LINE_CHANNEL_GROUPS,
  DrawingTool,
  TF_SECONDS,
  VALID_DATE_RE,
  computeAutoFlatChannelPrice,
  computeLinearRegressionChannel,
  dateStrToIstSec,
  formatIstDateStr,
  getBarChartTime,
  isDateScaleTimeframe,
  isLineOrChannelTool,
} from '../utils/chartEngine';

export type { DrawingTool };

export type DrawingLineStyle = 'solid' | 'dashed' | 'dotted';

export interface ChartAnchor {
  price: number;
  timeSec?: number;
  timeMs?: number;
  timeKey?: string;
  logical?: number;
}

export interface DrawingStyleProps {
  color?: string;
  opacity?: number;
  lineWidth?: 1 | 2 | 3 | 4;
  lineStyle?: DrawingLineStyle;
  label?: string;
  locked?: boolean;
}

export type ChartAnnotation = DrawingStyleProps &
  (
    | { id: string; kind: 'TRENDLINE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'RAY'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'INFO_LINE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'EXTENDED_LINE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'TREND_ANGLE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'HORIZONTAL'; price: number }
    | { id: string; kind: 'HORIZONTAL_RAY'; anchor: ChartAnchor }
    | { id: string; kind: 'VERTICAL'; anchor: ChartAnchor }
    | { id: string; kind: 'CROSS_LINE'; anchor: ChartAnchor }
    | { id: string; kind: 'RECTANGLE'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'CHANNEL'; p1: ChartAnchor; p2: ChartAnchor; offsetPrice: number }
    | { id: string; kind: 'REGRESSION_TREND'; p1: ChartAnchor; p2: ChartAnchor }
    | { id: string; kind: 'FLAT_CHANNEL'; p1: ChartAnchor; p2: ChartAnchor; flatPrice: number }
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

const TrendLineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="5" y1="19" x2="19" y2="5" />
    <circle cx="5" cy="19" r="1.8" fill="currentColor" />
    <circle cx="19" cy="5" r="1.8" fill="currentColor" />
  </svg>
);

const RayIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <line x1="5" y1="19" x2="19" y2="5" />
    <circle cx="5" cy="19" r="1.8" fill="currentColor" />
    <circle cx="13" cy="11" r="1.5" fill="currentColor" />
    <polyline points="15 5 19 5 19 9" />
  </svg>
);

const InfoLineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="4" y1="18" x2="16" y2="6" />
    <circle cx="4" cy="18" r="1.6" fill="currentColor" />
    <circle cx="16" cy="6" r="1.6" fill="currentColor" />
    <rect x="12" y="13" width="9" height="6" rx="1.5" strokeWidth={1.4} />
    <line x1="14.5" y1="16" x2="18.5" y2="16" strokeWidth={1.3} />
  </svg>
);

const ExtendedLineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="3" y1="21" x2="21" y2="3" />
    <circle cx="9" cy="15" r="1.6" fill="currentColor" />
    <circle cx="15" cy="9" r="1.6" fill="currentColor" />
  </svg>
);

const TrendAngleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="4" y1="18" x2="20" y2="18" strokeDasharray="2.5 2.5" />
    <line x1="4" y1="18" x2="18" y2="6" />
    <path d="M11 18 A7 7 0 0 0 9.4 13.4" strokeWidth={1.5} />
    <circle cx="4" cy="18" r="1.6" fill="currentColor" />
    <circle cx="18" cy="6" r="1.6" fill="currentColor" />
  </svg>
);

const HorizontalLineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="3" y1="12" x2="21" y2="12" />
    <circle cx="12" cy="12" r="1.8" fill="currentColor" />
  </svg>
);

const HorizontalRayIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="6" y1="12" x2="21" y2="12" />
    <circle cx="6" cy="12" r="1.9" fill="currentColor" />
  </svg>
);

const VerticalLineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="12" y1="3" x2="12" y2="21" />
    <circle cx="12" cy="12" r="1.8" fill="currentColor" />
  </svg>
);

const CrossLineIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="12" y1="3" x2="12" y2="21" />
    <circle cx="12" cy="12" r="1.8" fill="currentColor" />
  </svg>
);

const ParallelChannelIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <line x1="4" y1="15" x2="18" y2="5" />
    <line x1="6" y1="20" x2="20" y2="10" />
    <circle cx="4" cy="15" r="1.4" fill="currentColor" />
    <circle cx="18" cy="5" r="1.4" fill="currentColor" />
  </svg>
);

const RegressionTrendIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="4" y1="13" x2="19" y2="4" />
    <line x1="4" y1="17" x2="19" y2="8" strokeDasharray="2.5 2" />
    <line x1="4" y1="21" x2="19" y2="12" />
  </svg>
);

const FlatChannelIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className} aria-hidden="true">
    <line x1="4" y1="7" x2="20" y2="7" />
    <line x1="4" y1="18" x2="20" y2="12" />
    <circle cx="4" cy="18" r="1.4" fill="currentColor" />
    <circle cx="20" cy="12" r="1.4" fill="currentColor" />
    <circle cx="12" cy="7" r="1.4" fill="currentColor" />
  </svg>
);

const LINE_CHANNEL_ICON_MAP: Partial<
  Record<DrawingTool, React.FC<{ className?: string }>>
> = {
  TRENDLINE: TrendLineIcon,
  RAY: RayIcon,
  INFO_LINE: InfoLineIcon,
  EXTENDED_LINE: ExtendedLineIcon,
  TREND_ANGLE: TrendAngleIcon,
  HORIZONTAL: HorizontalLineIcon,
  HORIZONTAL_RAY: HorizontalRayIcon,
  VERTICAL: VerticalLineIcon,
  CROSS_LINE: CrossLineIcon,
  CHANNEL: ParallelChannelIcon,
  REGRESSION_TREND: RegressionTrendIcon,
  FLAT_CHANNEL: FlatChannelIcon,
};

const SECONDARY_TOOL_ITEMS: {
  id: DrawingTool;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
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
  const [flyoutOpen, setFlyoutOpen] = useState(false);
  const [lastLineTool, setLastLineTool] = useState<DrawingTool>('TRENDLINE');
  const flyoutContainerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openedByHoverRef = useRef<boolean>(false);

  useEffect(() => {
    if (isLineOrChannelTool(activeTool)) {
      setLastLineTool(activeTool);
    }
  }, [activeTool]);

  useEffect(() => {
    if (!flyoutOpen) return;
    const handleOutside = (e: Event) => {
      if (
        flyoutContainerRef.current &&
        !flyoutContainerRef.current.contains(e.target as Node)
      ) {
        setFlyoutOpen(false);
        openedByHoverRef.current = false;
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFlyoutOpen(false);
        openedByHoverRef.current = false;
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('mousedown', handleOutside, true);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('mousedown', handleOutside, true);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [flyoutOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleFlyoutEnter = () => {
    clearCloseTimer();
    if (!flyoutOpen) {
      openedByHoverRef.current = true;
      setFlyoutOpen(true);
    }
  };

  const handleFlyoutLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setFlyoutOpen(false);
      openedByHoverRef.current = false;
    }, 180);
  };

  const displayedLineTool = isLineOrChannelTool(activeTool)
    ? activeTool
    : lastLineTool;
  const displayedLineMeta =
    ALL_LINE_CHANNEL_TOOLS.find((t) => t.id === displayedLineTool) ??
    ALL_LINE_CHANNEL_TOOLS[0];
  const DisplayedLineIcon =
    LINE_CHANNEL_ICON_MAP[displayedLineTool] ?? TrendLineIcon;
  const lineGroupActive = isLineOrChannelTool(activeTool);

  return (
    <aside
      aria-label="Chart drawing tools"
      className={`relative z-[60] flex w-10 shrink-0 flex-col items-center justify-between border-r py-2 select-none ${
        isDark
          ? 'border-slate-800 bg-[#11151d] text-slate-300'
          : 'border-slate-200 bg-white text-slate-700'
      }`}
    >
      <div className="flex flex-col items-center gap-1">
        {/* Select / Crosshair */}
        <button
          type="button"
          title="Select / Crosshair (Esc)"
          aria-label="Select / Crosshair"
          aria-pressed={activeTool === 'CROSSHAIR'}
          onClick={() => {
            setFlyoutOpen(false);
            onSelectTool('CROSSHAIR');
          }}
          className={`flex h-7 w-7 items-center justify-center rounded transition-colors ${
            activeTool === 'CROSSHAIR'
              ? isDark
                ? 'bg-[#f97316]/20 text-[#fb923c] ring-1 ring-[#f97316]/50'
                : 'bg-orange-50 text-[#ea580c] ring-1 ring-orange-200'
              : isDark
              ? 'text-slate-300 hover:bg-[#1e2532] hover:text-white'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Crosshair className="h-[15px] w-[15px] stroke-[1.65]" />
        </button>

        {/* TradingView / Upstox Lines & Channels Flyout Sub-Menu Trigger */}
        <div
          ref={flyoutContainerRef}
          onMouseEnter={handleFlyoutEnter}
          onMouseLeave={handleFlyoutLeave}
          className="relative flex items-center"
        >
          <button
            type="button"
            title={`${displayedLineMeta.label}${
              displayedLineMeta.shortcut ? ` (${displayedLineMeta.shortcut})` : ''
            } — Click or hover for Lines & Channels`}
            aria-label="Lines and Channels tools"
            aria-haspopup="menu"
            aria-expanded={flyoutOpen}
            aria-pressed={lineGroupActive}
            onClick={() => {
              clearCloseTimer();
              onSelectTool(displayedLineTool);
              if (flyoutOpen && !openedByHoverRef.current) {
                setFlyoutOpen(false);
              } else {
                openedByHoverRef.current = false;
                setFlyoutOpen(true);
              }
            }}
            className={`relative flex h-7 w-7 items-center justify-center rounded transition-colors ${
              lineGroupActive || flyoutOpen
                ? isDark
                  ? 'bg-[#f97316]/20 text-[#fb923c] ring-1 ring-[#f97316]/50'
                  : 'bg-orange-50 text-[#ea580c] ring-1 ring-orange-200'
                : isDark
                ? 'text-slate-300 hover:bg-[#1e2532] hover:text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <DisplayedLineIcon className="h-[15px] w-[15px]" />
            <svg
              viewBox="0 0 6 6"
              aria-hidden="true"
              className="absolute bottom-[2px] right-[2px] h-[5px] w-[5px] fill-current opacity-75"
            >
              <polygon points="6,0 6,6 0,6" />
            </svg>
          </button>

          {flyoutOpen && (
            <div
              role="menu"
              aria-label="Lines and Channels sub-tools"
              onMouseEnter={clearCloseTimer}
              onMouseLeave={handleFlyoutLeave}
              className="absolute left-full top-0 z-[70] ml-1.5 w-[242px] rounded-lg border border-slate-700/85 bg-[#151a24] py-1.5 text-slate-200 shadow-2xl"
            >
              {DRAWING_LINE_CHANNEL_GROUPS.map((group, groupIdx) => (
                <div key={group.category}>
                  {groupIdx > 0 && (
                    <div className="my-1.5 border-t border-slate-800" />
                  )}
                  <div className="px-3 pb-1 pt-1 text-[10px] font-bold tracking-wider text-slate-400">
                    {group.category}
                  </div>
                  <div className="flex flex-col px-1">
                    {group.items.map((item) => {
                      const ItemIcon =
                        LINE_CHANNEL_ICON_MAP[item.id] ?? TrendLineIcon;
                      const selected = activeTool === item.id;
                      const remembered =
                        !lineGroupActive && lastLineTool === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            clearCloseTimer();
                            setLastLineTool(item.id);
                            onSelectTool(item.id);
                            setFlyoutOpen(false);
                            openedByHoverRef.current = false;
                          }}
                          className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12px] transition-colors ${
                            selected
                              ? 'bg-[#2962FF]/25 font-semibold text-white'
                              : remembered
                              ? 'bg-slate-800/70 text-slate-100 hover:bg-[#1f2636]'
                              : 'text-slate-200 hover:bg-[#1f2636] hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <ItemIcon
                              className={`h-4 w-4 shrink-0 ${
                                selected ? 'text-[#60a5fa]' : 'text-slate-300'
                              }`}
                            />
                            <span>{item.label}</span>
                          </span>
                          {item.shortcut && (
                            <span className="font-mono text-[10px] text-slate-400">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Remaining Drawing Tools */}
        {SECONDARY_TOOL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={active}
              onClick={() => {
                setFlyoutOpen(false);
                onSelectTool(item.id);
              }}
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

const COLOR_GRID_SWATCHES = [
  { label: 'Red', hex: '#EF4444' },
  { label: 'Orange', hex: '#F97316' },
  { label: 'Amber', hex: '#F59E0B' },
  { label: 'Yellow', hex: '#EAB308' },
  { label: 'Green', hex: '#22C55E' },
  { label: 'Emerald', hex: '#10B981' },
  { label: 'Cyan', hex: '#06B6D4' },
  { label: 'Sky', hex: '#0EA5E9' },
  { label: 'Blue', hex: '#2563EB' },
  { label: 'Indigo', hex: '#6366F1' },
  { label: 'Violet', hex: '#8B5CF6' },
  { label: 'Pink', hex: '#EC4899' },
  { label: 'White', hex: '#F8FAFC' },
  { label: 'Light Gray', hex: '#CBD5E1' },
  { label: 'Slate', hex: '#94A3B8' },
  { label: 'Muted Slate', hex: '#475569' },
  { label: 'Charcoal', hex: '#1E293B' },
  { label: 'Black', hex: '#0F172A' },
];

function dashArrayForStyle(style: DrawingLineStyle | undefined): string | undefined {
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '2 3';
  return undefined;
}

function clipSegmentToXBounds(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  maxX: number
): { x1: number; y1: number; x2: number; y2: number; visible: boolean } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 1e-6) {
    const inside = x1 >= minX && x1 <= maxX;
    return { x1, y1, x2, y2, visible: inside };
  }
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx];
  const q = [x1 - minX, maxX - x1];
  for (let i = 0; i < 2; i++) {
    if (p[i] < 0) {
      const r = q[i] / p[i];
      if (r > t1) return { x1, y1, x2, y2, visible: false };
      if (r > t0) t0 = r;
    } else if (p[i] > 0) {
      const r = q[i] / p[i];
      if (r < t0) return { x1, y1, x2, y2, visible: false };
      if (r < t1) t1 = r;
    }
  }
  return {
    x1: x1 + t0 * dx,
    y1: y1 + t0 * dy,
    x2: x1 + t1 * dx,
    y2: y1 + t1 * dy,
    visible: t0 <= t1,
  };
}

function projectInfiniteRayOrLine(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bothSides: boolean,
  svgW: number,
  svgH: number
): { x1: number; y1: number; x2: number; y2: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) {
    return {
      x1: bothSides ? -200 : ax,
      y1: ay,
      x2: svgW + 200,
      y2: ay,
    };
  }
  const ux = dx / len;
  const uy = dy / len;
  const margin = 300;
  const minX = -margin;
  const maxX = svgW + margin;
  const minY = -margin;
  const maxY = svgH + margin;

  const tCandidates: number[] = [];
  if (Math.abs(ux) > 1e-6) {
    tCandidates.push((minX - ax) / ux, (maxX - ax) / ux);
  }
  if (Math.abs(uy) > 1e-6) {
    tCandidates.push((minY - ay) / uy, (maxY - ay) / uy);
  }

  // Filter t values whose point stays inside [minX..maxX] x [minY..maxY]
  const inBox = tCandidates.filter((t) => {
    const px = ax + ux * t;
    const py = ay + uy * t;
    return (
      px >= minX - 2 &&
      px <= maxX + 2 &&
      py >= minY - 2 &&
      py <= maxY + 2
    );
  });

  if (bothSides) {
    if (inBox.length >= 2) {
      const tMin = Math.min(...inBox);
      const tMax = Math.max(...inBox);
      return {
        x1: ax + ux * tMin,
        y1: ay + uy * tMin,
        x2: ax + ux * tMax,
        y2: ay + uy * tMax,
      };
    }
    return {
      x1: ax - ux * 2600,
      y1: ay - uy * 2600,
      x2: ax + ux * 2600,
      y2: ay + uy * 2600,
    };
  }

  // Forward ray (t >= 0)
  const forwardTs = inBox.filter((t) => t >= 0);
  const startT =
    ax >= minX && ax <= maxX && ay >= minY && ay <= maxY
      ? 0
      : forwardTs.length > 0
      ? Math.min(...forwardTs)
      : 0;
  const endT =
    forwardTs.length > 0 ? Math.max(...forwardTs, len) : Math.max(len, 2200);
  return {
    x1: ax + ux * startT,
    y1: ay + uy * startT,
    x2: ax + ux * endT,
    y2: ay + uy * endT,
  };
}

function computeAutoChannelOffset(
  p1: ChartAnchor,
  p2: ChartAnchor,
  bars: CandleBar[]
): number {
  const refPrice = Math.max((Math.abs(p1.price) + Math.abs(p2.price)) * 0.5, 1);
  if (bars.length === 0) return Number((refPrice * 0.02).toFixed(2));

  const l1 = p1.logical ?? 0;
  const l2 = p2.logical ?? 0;
  const i1 = Math.max(0, Math.min(bars.length - 1, Math.round(Math.min(l1, l2))));
  const i2 = Math.max(0, Math.min(bars.length - 1, Math.round(Math.max(l1, l2))));
  const span = Math.max(l2 - l1, 1e-6);

  let maxAbove = 0;
  let maxBelow = 0;
  for (let i = i1; i <= i2; i++) {
    const baseAtI = p1.price + ((p2.price - p1.price) * (i - l1)) / span;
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

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [, setTick] = useState(0);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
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

  useEffect(() => {
    setColorPickerOpen(false);
  }, [selectedId]);

  // Click anywhere outside the selected drawing or its floating toolbar to deselect/close immediately
  useEffect(() => {
    if (!selectedId) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) {
        onSelectAnnotation(null);
        return;
      }
      if (target.closest('[data-drawing-toolbar="true"]')) {
        if (
          colorPickerOpen &&
          !target.closest('[data-color-picker-area="true"]')
        ) {
          setColorPickerOpen(false);
        }
        return;
      }
      if (target.closest('[data-drawing-item="true"]')) {
        return;
      }
      setColorPickerOpen(false);
      onSelectAnnotation(null);
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () =>
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
  }, [selectedId, colorPickerOpen, onSelectAnnotation]);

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

  const computeExactTimestampFromLogical = useCallback(
    (logical: number): { timeSec: number; timeMs: number; timeKey?: string } | null => {
      if (bars.length === 0 || !Number.isFinite(logical)) return null;
      const stepSec = TF_SECONDS[timeframe];
      const lastIdx = bars.length - 1;

      if (logical <= 0) {
        const sec = bars[0].timeSec + logical * stepSec;
        return {
          timeSec: Number(sec.toFixed(3)),
          timeMs: Math.round(sec * 1000),
          timeKey: Math.abs(logical) < 0.02 ? bars[0].timeKey : undefined,
        };
      }

      if (logical >= lastIdx) {
        const sec = bars[lastIdx].timeSec + (logical - lastIdx) * stepSec;
        return {
          timeSec: Number(sec.toFixed(3)),
          timeMs: Math.round(sec * 1000),
          timeKey: Math.abs(logical - lastIdx) < 0.02 ? bars[lastIdx].timeKey : undefined,
        };
      }

      const i0 = Math.floor(logical);
      const i1 = Math.min(lastIdx, i0 + 1);
      const frac = logical - i0;
      const t0 = bars[i0].timeSec;
      const t1 = bars[i1].timeSec;
      const gapSec = t1 - t0;

      // Exact integer bar click or tiny sub-pixel jitter around candle center
      if (Math.abs(frac) < 0.03) {
        return {
          timeSec: t0,
          timeMs: Math.round(t0 * 1000),
          timeKey: bars[i0].timeKey,
        };
      }
      if (Math.abs(frac - 1) < 0.03) {
        return {
          timeSec: t1,
          timeMs: Math.round(t1 * 1000),
          timeKey: bars[i1].timeKey,
        };
      }

      // Consecutive bars without overnight/weekend gap: exact continuous time interpolation
      if (gapSec > 0 && gapSec <= stepSec * 2.5) {
        const exactSec = t0 + gapSec * frac;
        return {
          timeSec: Number(exactSec.toFixed(3)),
          timeMs: Math.round(exactSec * 1000),
        };
      }

      // Across an overnight/weekend market gap: keep timestamp anchored to its session side instead of bogus mid-night times
      if (frac <= 0.5) {
        const exactSec = t0 + frac * stepSec;
        return {
          timeSec: Number(exactSec.toFixed(3)),
          timeMs: Math.round(exactSec * 1000),
        };
      }
      const exactSec = t1 - (1 - frac) * stepSec;
      return {
        timeSec: Number(exactSec.toFixed(3)),
        timeMs: Math.round(exactSec * 1000),
      };
    },
    [bars, timeframe]
  );

  const enrichAnchor = useCallback(
    (logical: number, rawPrice: number, applyMagnet: boolean): ChartAnchor => {
      const roundedIdx = Math.round(logical);
      const inBounds = roundedIdx >= 0 && roundedIdx < bars.length;
      const bar = inBounds ? bars[roundedIdx] : undefined;

      if (!applyMagnet || !bar) {
        const exactTime = computeExactTimestampFromLogical(logical);
        return exactTime
          ? {
              price: rawPrice,
              timeSec: exactTime.timeSec,
              timeMs: exactTime.timeMs,
              timeKey: exactTime.timeKey,
              logical,
            }
          : { price: rawPrice, logical };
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
        price: best,
        timeSec: targetBar.timeSec,
        timeMs: Math.round(targetBar.timeSec * 1000),
        timeKey: targetBar.timeKey,
        logical: targetIdx,
      };
    },
    [bars, computeExactTimestampFromLogical]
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
      const targetSec =
        anchor.timeMs !== undefined && Number.isFinite(anchor.timeMs)
          ? anchor.timeMs / 1000
          : anchor.timeSec !== undefined && Number.isFinite(anchor.timeSec)
          ? anchor.timeSec
          : undefined;

      if (targetSec !== undefined) {
        const roundedSec = Math.round(targetSec);
        if (Math.abs(targetSec - roundedSec) < 0.05) {
          const idx = barIndexLookup.bySec.get(roundedSec);
          if (idx !== undefined) return idx;
        }
        return null;
      }
      if (anchor.timeKey !== undefined) {
        const idx = barIndexLookup.byKey.get(anchor.timeKey);
        if (idx !== undefined) return idx;
      }
      return null;
    },
    [barIndexLookup]
  );

  const getAnchorTargetSec = useCallback((anchor: ChartAnchor): number | null => {
    if (anchor.timeMs !== undefined && Number.isFinite(anchor.timeMs)) {
      return anchor.timeMs / 1000;
    }
    if (anchor.timeSec !== undefined && Number.isFinite(anchor.timeSec)) {
      return anchor.timeSec;
    }
    if (anchor.timeKey !== undefined) {
      const trimmed = anchor.timeKey.trim();
      if (VALID_DATE_RE.test(trimmed)) {
        return dateStrToIstSec(trimmed);
      }
      const num = Number(trimmed);
      if (Number.isFinite(num)) return num;
    }
    return null;
  }, []);

  // Resolve any anchor across timeframes using its true epoch timestamp (never candle index)
  const resolveEffectiveLogical = useCallback(
    (anchor: ChartAnchor): number => {
      if (bars.length === 0) return anchor.logical ?? 0;

      const targetSec = getAnchorTargetSec(anchor);
      if (targetSec === null) return anchor.logical ?? 0;

      // 1. Exact bar timestamp match
      const exactIdx = resolveAnchorBarIndex(anchor);
      if (exactIdx !== null) return exactIdx;

      // 2. Date-scale timeframes (1D / 1W / 1M): match calendar date / month bucket accurately
      if (isDateScaleTimeframe(timeframe)) {
        const targetDateStr = formatIstDateStr(targetSec * 1000);
        const directDateIdx = barIndexLookup.byKey.get(targetDateStr);
        if (directDateIdx !== undefined) return directDateIdx;

        if (timeframe === '1M') {
          const targetYm = targetDateStr.slice(0, 7);
          const monthIdx = bars.findIndex((b) => b.timeKey.startsWith(targetYm));
          if (monthIdx >= 0) return monthIdx;
        }
      }

      const firstSec = bars[0].timeSec;
      const lastIdx = bars.length - 1;
      const lastSec = bars[lastIdx].timeSec;
      const stepSec = TF_SECONDS[timeframe];

      // 3. Outside loaded bar history: scale using real span / bar density
      if (targetSec <= firstSec) {
        if (targetSec === firstSec) return 0;
        const diffSec = firstSec - targetSec;
        if (diffSec <= stepSec * 4 || lastIdx === 0) {
          return (targetSec - firstSec) / stepSec;
        }
        const totalSpan = lastSec - firstSec;
        const avgCalendarPerBar =
          totalSpan > lastIdx * stepSec * 1.35 ? totalSpan / lastIdx : stepSec;
        return (targetSec - firstSec) / avgCalendarPerBar;
      }

      if (targetSec >= lastSec) {
        if (targetSec === lastSec) return lastIdx;
        const diffSec = targetSec - lastSec;
        if (isDateScaleTimeframe(timeframe) && diffSec < stepSec) {
          return lastIdx + Math.min(0.45, diffSec / stepSec);
        }
        if (diffSec <= stepSec * 4 || lastIdx === 0) {
          return lastIdx + diffSec / stepSec;
        }
        const totalSpan = lastSec - firstSec;
        const avgCalendarPerBar =
          totalSpan > lastIdx * stepSec * 1.35 ? totalSpan / lastIdx : stepSec;
        return lastIdx + diffSec / avgCalendarPerBar;
      }

      // 4. Inside [firstSec, lastSec]: binary search largest lo where bars[lo].timeSec <= targetSec
      let lo = 0;
      let hi = lastIdx;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (bars[mid].timeSec <= targetSec) {
          lo = mid;
        } else {
          hi = mid - 1;
        }
      }

      const next = Math.min(lastIdx, lo + 1);
      const span = bars[next].timeSec - bars[lo].timeSec;
      if (span <= 0) return lo;

      // Normal consecutive bars (5m <-> 15m during active session): exact linear time interpolation
      if (span <= stepSec * 2.5) {
        const frac = Math.max(0, Math.min(1, (targetSec - bars[lo].timeSec) / span));
        return lo + frac;
      }

      // Overnight / weekend / holiday gap between bars[lo] and bars[next]:
      // Map within the bar's true slot instead of stretching across 18-hour/weekend dead time
      const diffFromLo = targetSec - bars[lo].timeSec;
      const diffBeforeNext = bars[next].timeSec - targetSec;
      if (diffFromLo <= stepSec) {
        return lo + Math.min(0.48, (diffFromLo / stepSec) * 0.48);
      }
      if (diffBeforeNext <= stepSec * 0.5) {
        return next - Math.min(0.48, (diffBeforeNext / stepSec) * 0.48);
      }
      return isDateScaleTimeframe(timeframe)
        ? lo + Math.min(0.48, (diffFromLo / span) * 0.48)
        : next;
    },
    [bars, timeframe, barIndexLookup, resolveAnchorBarIndex, getAnchorTargetSec]
  );

  const logicalToPixelX = useCallback(
    (effLogical: number): number | null => {
      const chart = chartRef.current;
      if (!chart || bars.length === 0 || !Number.isFinite(effLogical)) return null;

      try {
        const ts = chart.timeScale();
        const lastIdx = bars.length - 1;

        const barCenterX = (idx: number): number | null => {
          if (idx < 0 || idx > lastIdx || !bars[idx]) return null;
          const tx = ts.timeToCoordinate(getBarChartTime(bars[idx], timeframe));
          if (tx !== null && Number.isFinite(tx)) return Number(tx);
          const lx = ts.logicalToCoordinate(idx as never);
          if (lx !== null && Number.isFinite(lx)) return Number(lx);
          return null;
        };

        if (effLogical >= 0 && effLogical <= lastIdx) {
          if (Number.isInteger(effLogical)) {
            const exactX = barCenterX(effLogical);
            if (exactX !== null) return exactX;
          }
          const i0 = Math.floor(effLogical);
          const i1 = Math.min(lastIdx, i0 + 1);
          const x0 = barCenterX(i0);
          if (i0 === i1) {
            if (x0 !== null) return x0;
          } else {
            const x1 = barCenterX(i1);
            if (x0 !== null && x1 !== null) {
              return x0 + (x1 - x0) * (effLogical - i0);
            }
          }
        }

        // Direct coordinate lookup (also works near chart edges)
        const direct = ts.logicalToCoordinate(effLogical as never);
        if (direct !== null && Number.isFinite(direct)) {
          return Number(direct);
        }

        // Linear bar-spacing fallback for far out-of-range cross-timeframe timestamps
        const visRange = ts.getVisibleLogicalRange();
        const refA =
          visRange && Number.isFinite(visRange.from)
            ? Math.max(0, Math.min(lastIdx, Math.round(visRange.from + 1)))
            : 0;
        const refB =
          visRange && Number.isFinite(visRange.to)
            ? Math.max(0, Math.min(lastIdx, Math.round(visRange.to - 1)))
            : lastIdx;
        const altB = refB !== refA ? refB : Math.min(lastIdx, Math.max(0, refA + 1));
        const xA = barCenterX(refA);
        const xB = barCenterX(altB);
        if (xA !== null) {
          const pxPerBar =
            altB !== refA && xB !== null ? (xB - xA) / (altB - refA) : 7;
          return xA + (effLogical - refA) * pxPerBar;
        }
        return null;
      } catch {
        return null;
      }
    },
    [chartRef, bars, timeframe]
  );

  const anchorToPixel = useCallback(
    (anchor: ChartAnchor): { x: number; y: number } | null => {
      const series = seriesRef.current;
      if (!series || bars.length === 0) return null;

      try {
        const effLogical = resolveEffectiveLogical(anchor);
        const x = logicalToPixelX(effLogical);
        const y = series.priceToCoordinate(anchor.price);
        if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) {
          return null;
        }
        return { x, y: Number(y) };
      } catch {
        return null;
      }
    },
    [seriesRef, bars.length, resolveEffectiveLogical, logicalToPixelX]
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
      const baseLogical = resolveEffectiveLogical(origAnchor);
      const nextLogical = baseLogical + dLog;
      const nextPrice = origAnchor.price + dPrice;
      const exactTime = computeExactTimestampFromLogical(nextLogical);
      return exactTime
        ? {
            price: nextPrice,
            timeSec: exactTime.timeSec,
            timeMs: exactTime.timeMs,
            timeKey: exactTime.timeKey,
            logical: nextLogical,
          }
        : { price: nextPrice, logical: nextLogical };
    },
    [resolveEffectiveLogical, computeExactTimestampFromLogical]
  );

  // Drag handler for selected drawings
  useEffect(() => {
    if (!dragState) return;
    const handleMove = (e: PointerEvent) => {
      const hit = pixelToAnchor(e.clientX, e.clientY, dragState.handle !== 'move');
      if (!hit) return;
      const dLog = (hit.anchor.logical ?? 0) - (dragState.startAnchor.logical ?? 0);
      const dPrice = hit.anchor.price - dragState.startAnchor.price;
      const orig = dragState.origAnn;

      if (orig.kind === 'HORIZONTAL') {
        onUpdateAnnotation(orig.id, {
          price: Number(hit.anchor.price.toFixed(2)),
        } as Partial<ChartAnnotation>);
      } else if (
        orig.kind === 'TEXT' ||
        orig.kind === 'HORIZONTAL_RAY' ||
        orig.kind === 'VERTICAL' ||
        orig.kind === 'CROSS_LINE'
      ) {
        onUpdateAnnotation(orig.id, {
          anchor:
            dragState.handle === 'p1'
              ? hit.anchor
              : shiftAnchor(orig.anchor, dLog, dPrice),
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
      } else if (orig.kind === 'FLAT_CHANNEL') {
        if (dragState.handle === 'p1') {
          onUpdateAnnotation(orig.id, { p1: hit.anchor } as Partial<ChartAnnotation>);
        } else if (dragState.handle === 'p2') {
          onUpdateAnnotation(orig.id, { p2: hit.anchor } as Partial<ChartAnnotation>);
        } else if (dragState.handle === 'offset') {
          onUpdateAnnotation(orig.id, {
            flatPrice: Number(hit.anchor.price.toFixed(2)),
          } as Partial<ChartAnnotation>);
        } else {
          onUpdateAnnotation(orig.id, {
            p1: shiftAnchor(orig.p1, dLog, dPrice),
            p2: shiftAnchor(orig.p2, dLog, dPrice),
            flatPrice: Number((orig.flatPrice + dPrice).toFixed(2)),
          } as Partial<ChartAnnotation>);
        }
      } else if (
        orig.kind === 'TRENDLINE' ||
        orig.kind === 'RAY' ||
        orig.kind === 'INFO_LINE' ||
        orig.kind === 'EXTENDED_LINE' ||
        orig.kind === 'TREND_ANGLE' ||
        orig.kind === 'REGRESSION_TREND' ||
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
        : activeTool === 'REGRESSION_TREND'
        ? '#3B82F6'
        : activeTool === 'FLAT_CHANNEL'
        ? '#0EA5E9'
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

    if (activeTool === 'HORIZONTAL_RAY') {
      const id = `ann-${Date.now()}`;
      onAddAnnotation({
        id,
        kind: 'HORIZONTAL_RAY',
        anchor: hit.anchor,
        color: '#2563EB',
        lineWidth: 2,
        lineStyle: 'solid',
      });
      onSelectAnnotation(id);
      onFinishTool();
      return;
    }

    if (activeTool === 'VERTICAL') {
      const id = `ann-${Date.now()}`;
      onAddAnnotation({
        id,
        kind: 'VERTICAL',
        anchor: hit.anchor,
        color: '#8B5CF6',
        lineWidth: 1,
        lineStyle: 'dashed',
      });
      onSelectAnnotation(id);
      onFinishTool();
      return;
    }

    if (activeTool === 'CROSS_LINE') {
      const id = `ann-${Date.now()}`;
      onAddAnnotation({
        id,
        kind: 'CROSS_LINE',
        anchor: hit.anchor,
        color: '#0EA5E9',
        lineWidth: 1,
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
      } else if (activeTool === 'INFO_LINE') {
        onAddAnnotation({
          id,
          kind: 'INFO_LINE',
          p1: draftAnchor,
          p2: hit.anchor,
          color: '#38BDF8',
          lineWidth: 2,
          lineStyle: 'solid',
        });
      } else if (activeTool === 'EXTENDED_LINE') {
        onAddAnnotation({
          id,
          kind: 'EXTENDED_LINE',
          p1: draftAnchor,
          p2: hit.anchor,
          color: defaultColor,
          lineWidth: 2,
          lineStyle: 'solid',
        });
      } else if (activeTool === 'TREND_ANGLE') {
        onAddAnnotation({
          id,
          kind: 'TREND_ANGLE',
          p1: draftAnchor,
          p2: hit.anchor,
          color: '#F59E0B',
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
      } else if (activeTool === 'REGRESSION_TREND') {
        onAddAnnotation({
          id,
          kind: 'REGRESSION_TREND',
          p1: draftAnchor,
          p2: hit.anchor,
          color: '#3B82F6',
          lineWidth: 1,
          lineStyle: 'solid',
        });
      } else if (activeTool === 'FLAT_CHANNEL') {
        onAddAnnotation({
          id,
          kind: 'FLAT_CHANNEL',
          p1: draftAnchor,
          p2: hit.anchor,
          flatPrice: computeAutoFlatChannelPrice(
            draftAnchor.logical ?? 0,
            draftAnchor.price,
            hit.anchor.logical ?? 0,
            hit.anchor.price,
            bars
          ),
          color: '#0EA5E9',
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
    setHoverAnchor(hit.anchor);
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
    if (!draftAnchor && hoverAnchor) {
      if (activeTool === 'HORIZONTAL') {
        return {
          id: 'preview-hline',
          kind: 'HORIZONTAL',
          price: Number(hoverAnchor.price.toFixed(2)),
          color: '#2563EB',
          lineWidth: 1,
          lineStyle: 'dashed',
        };
      }
      if (activeTool === 'HORIZONTAL_RAY') {
        return {
          id: 'preview-hray',
          kind: 'HORIZONTAL_RAY',
          anchor: hoverAnchor,
          color: '#2563EB',
          lineWidth: 1,
          lineStyle: 'solid',
        };
      }
      if (activeTool === 'VERTICAL') {
        return {
          id: 'preview-vline',
          kind: 'VERTICAL',
          anchor: hoverAnchor,
          color: '#8B5CF6',
          lineWidth: 1,
          lineStyle: 'dashed',
        };
      }
      if (activeTool === 'CROSS_LINE') {
        return {
          id: 'preview-cross',
          kind: 'CROSS_LINE',
          anchor: hoverAnchor,
          color: '#0EA5E9',
          lineWidth: 1,
          lineStyle: 'dashed',
        };
      }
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
    if (activeTool === 'INFO_LINE') {
      return {
        id: 'preview',
        kind: 'INFO_LINE',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#38BDF8',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'EXTENDED_LINE') {
      return {
        id: 'preview',
        kind: 'EXTENDED_LINE',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#2563EB',
        lineWidth: 2,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'TREND_ANGLE') {
      return {
        id: 'preview',
        kind: 'TREND_ANGLE',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#F59E0B',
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
    if (activeTool === 'REGRESSION_TREND') {
      return {
        id: 'preview',
        kind: 'REGRESSION_TREND',
        p1: draftAnchor,
        p2: hoverAnchor,
        color: '#3B82F6',
        lineWidth: 1,
        lineStyle: 'solid',
      };
    }
    if (activeTool === 'FLAT_CHANNEL') {
      return {
        id: 'preview',
        kind: 'FLAT_CHANNEL',
        p1: draftAnchor,
        p2: hoverAnchor,
        flatPrice: computeAutoFlatChannelPrice(
          draftAnchor.logical ?? 0,
          draftAnchor.price,
          hoverAnchor.logical ?? 0,
          hoverAnchor.price,
          bars
        ),
        color: '#0EA5E9',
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
    const clampX = (x: number) => Math.max(40, Math.min(x, Math.max(svgWidth - 40, 40)));
    const clampY = (y: number) => Math.max(24, Math.min(y, Math.max(svgHeight - 36, 24)));

    if (ann.kind === 'HORIZONTAL') {
      const y = priceToY(ann.price);
      if (y === null) return null;
      return { x: Math.min(svgWidth * 0.45, 260), y: clampY(y) };
    }
    if (
      ann.kind === 'TEXT' ||
      ann.kind === 'HORIZONTAL_RAY' ||
      ann.kind === 'CROSS_LINE'
    ) {
      const pos = anchorToPixel(ann.anchor);
      if (!pos) return null;
      return { x: clampX(pos.x), y: clampY(pos.y) };
    }
    if (ann.kind === 'VERTICAL') {
      const pos = anchorToPixel(ann.anchor);
      if (!pos) return null;
      return { x: clampX(pos.x), y: svgHeight * 0.35 };
    }
    if (ann.kind === 'BRUSH') {
      const pts = ann.points
        .map((p) => anchorToPixel(p))
        .filter((p): p is { x: number; y: number } => p !== null);
      if (pts.length === 0) return null;
      const mid = pts[Math.floor(pts.length / 2)];
      return { x: clampX(mid.x), y: clampY(Math.min(...pts.map((p) => p.y))) };
    }
    if ('p1' in ann && 'p2' in ann) {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      return {
        x: clampX((a.x + b.x) / 2),
        y: clampY(Math.min(a.y, b.y)),
      };
    }
    return null;
  };

  const renderAnnotation = (ann: ChartAnnotation) => {
    const isPreview = ann.id.startsWith('preview');
    const isSelected = !isPreview && ann.id === selectedId;
    const strokeColor = ann.color ?? '#2563EB';
    const annOpacity = Math.max(0.1, Math.min(1, ann.opacity ?? 1));
    const strokeWidth = ann.lineWidth ?? 2;
    const dashArray = dashArrayForStyle(ann.lineStyle);
    const showHandles = isSelected || isPreview;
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
          data-drawing-item="true"
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <line
            x1={0}
            x2={svgWidth}
            y1={y}
            y2={y}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
          />
          <g opacity={annOpacity}>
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
          {showHandles && (
            <circle
              cx={Math.min(svgWidth * 0.5, 320)}
              cy={y}
              r={isSelected ? 5 : 3.5}
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={1.8}
            />
          )}
        </g>
      );
    }

    const renderOffRangeEdgeBadge = (
      side: 'left' | 'right',
      refPrice: number,
      titleText: string
    ) => {
      const rawY = priceToY(refPrice);
      if (rawY === null) return null;
      const clampedY = Math.max(18, Math.min(rawY, Math.max(svgHeight - 24, 18)));
      const badgeLabel =
        ann.label?.trim() || `${titleText} · ${refPrice.toFixed(1)}`;
      const pillText = side === 'left' ? `◀ ${badgeLabel}` : `${badgeLabel} ▶`;
      const pillW = Math.max(pillText.length * 6.1 + 14, 72);
      const pillX = side === 'left' ? 8 : Math.max(8, svgWidth - pillW - 8);
      return (
        <g
          key={ann.id}
          data-drawing-item="true"
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <g opacity={Math.max(0.45, annOpacity * 0.85)}>
            <line
              x1={side === 'left' ? 0 : Math.max(0, svgWidth - 48)}
              x2={side === 'left' ? 48 : svgWidth}
              y1={clampedY}
              y2={clampedY}
              stroke={strokeColor}
              strokeWidth={1.3}
              strokeDasharray="3 3"
            />
            <rect
              x={pillX}
              y={clampedY - 9.5}
              width={pillW}
              height={19}
              rx={4}
              fill={isDark ? '#151a24' : '#ffffff'}
              fillOpacity={0.94}
              stroke={isSelected ? '#FFFFFF' : strokeColor}
              strokeWidth={isSelected ? 1.6 : 1.1}
            />
            <text
              x={pillX + pillW / 2}
              y={clampedY + 3}
              textAnchor="middle"
              fill={isDark ? '#e2e8f0' : '#0f172a'}
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {pillText}
            </text>
          </g>
        </g>
      );
    };

    if (ann.kind === 'TRENDLINE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const clipped = clipSegmentToXBounds(a.x, a.y, b.x, b.y, -240, svgWidth + 240);
      if (!clipped.visible && !isPreview) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.p2.price,
          'Trend'
        );
      }
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={clipped.x1}
            y1={clipped.y1}
            x2={clipped.x2}
            y2={clipped.y2}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={clipped.x1}
              y1={clipped.y1}
              x2={clipped.x2}
              y2={clipped.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            {ann.label && (
              <text
                x={(clipped.x1 + clipped.x2) / 2}
                y={(clipped.y1 + clipped.y2) / 2 - 7}
                textAnchor="middle"
                fill={strokeColor}
                fontSize="11"
                fontWeight="700"
              >
                {ann.label}
              </text>
            )}
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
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
                r={isSelected ? 5.2 : 3.5}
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
            </>
          )}
        </g>
      );
    }

    if (ann.kind === 'CHANNEL') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      const a2Y = priceToY(ann.p1.price + ann.offsetPrice);
      const b2Y = priceToY(ann.p2.price + ann.offsetPrice);
      if (!a || !b || a2Y === null || b2Y === null) return null;

      const baseSeg = clipSegmentToXBounds(a.x, a.y, b.x, b.y, -240, svgWidth + 240);
      const offSeg = clipSegmentToXBounds(a.x, a2Y, b.x, b2Y, -240, svgWidth + 240);
      if (!baseSeg.visible && !offSeg.visible && !isPreview) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.p2.price,
          'Channel'
        );
      }

      const midX = (baseSeg.x1 + baseSeg.x2) * 0.5;
      const midParallelY = (offSeg.y1 + offSeg.y2) * 0.5;
      const midCenterY1 = (baseSeg.y1 + offSeg.y1) * 0.5;
      const midCenterY2 = (baseSeg.y2 + offSeg.y2) * 0.5;

      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <g opacity={annOpacity}>
            <polygon
              points={`${baseSeg.x1},${baseSeg.y1} ${baseSeg.x2},${baseSeg.y2} ${offSeg.x2},${offSeg.y2} ${offSeg.x1},${offSeg.y1}`}
              fill={strokeColor}
              fillOpacity={isSelected ? 0.16 : 0.09}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={midCenterY1}
              x2={baseSeg.x2}
              y2={midCenterY2}
              stroke={strokeColor}
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="4 4"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={baseSeg.y1}
              x2={baseSeg.x2}
              y2={baseSeg.y2}
              stroke="transparent"
              strokeWidth={12}
              pointerEvents="stroke"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={baseSeg.y1}
              x2={baseSeg.x2}
              y2={baseSeg.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={offSeg.x1}
              y1={offSeg.y1}
              x2={offSeg.x2}
              y2={offSeg.y2}
              stroke="transparent"
              strokeWidth={12}
              pointerEvents="stroke"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'offset')}
            />
            <line
              x1={offSeg.x1}
              y1={offSeg.y1}
              x2={offSeg.x2}
              y2={offSeg.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            {ann.label && (
              <text
                x={midX}
                y={Math.min((baseSeg.y1 + baseSeg.y2) * 0.5, midParallelY) - 8}
                textAnchor="middle"
                fill={strokeColor}
                fontSize="11"
                fontWeight="700"
              >
                {ann.label}
              </text>
            )}
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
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
                r={isSelected ? 5.2 : 3.5}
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
                r={isSelected ? 5 : 3.4}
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
            </>
          )}
        </g>
      );
    }

    if (ann.kind === 'RAY') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const proj = projectInfiniteRayOrLine(a.x, a.y, b.x, b.y, false, svgWidth, svgHeight);
      const clipped = clipSegmentToXBounds(
        proj.x1,
        proj.y1,
        proj.x2,
        proj.y2,
        -240,
        svgWidth + 240
      );
      if (!clipped.visible && !isPreview) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.p2.price,
          'Ray'
        );
      }
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={clipped.x1}
            y1={clipped.y1}
            x2={clipped.x2}
            y2={clipped.y2}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={clipped.x1}
              y1={clipped.y1}
              x2={clipped.x2}
              y2={clipped.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            {ann.label && (
              <text
                x={Math.max(12, Math.min(b.x + 8, svgWidth - 80))}
                y={Math.max(16, Math.min(b.y - 6, svgHeight - 16))}
                fill={strokeColor}
                fontSize="11"
                fontWeight="700"
              >
                {ann.label}
              </text>
            )}
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={isSelected ? 5.2 : 3.5}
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

    if (ann.kind === 'RECTANGLE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const rawMinX = Math.min(a.x, b.x);
      const rawMaxX = Math.max(a.x, b.x);
      if ((rawMaxX < -6 || rawMinX > svgWidth + 6) && !isPreview) {
        return renderOffRangeEdgeBadge(
          rawMaxX < 0 ? 'left' : 'right',
          ann.p2.price,
          'Zone'
        );
      }
      const clampedLeft = Math.max(-240, rawMinX);
      const clampedRight = Math.min(svgWidth + 240, rawMaxX);
      const x = clampedLeft;
      const y = Math.min(a.y, b.y);
      const w = Math.max(clampedRight - clampedLeft, 4);
      const h = Math.max(Math.abs(b.y - a.y), 4);
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <g opacity={annOpacity}>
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
          </g>
          {showHandles && (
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
      const rawLeftX = Math.min(a.x, b.x);
      const rawRightX = Math.max(a.x, b.x, rawLeftX + 120);
      if ((rawRightX < -6 || rawLeftX > svgWidth + 6) && !isPreview) {
        return renderOffRangeEdgeBadge(
          rawRightX < 0 ? 'left' : 'right',
          ann.p2.price,
          'Fib'
        );
      }
      const leftX = Math.max(-240, rawLeftX);
      const rightX = Math.min(svgWidth + 240, rawRightX);
      const diff = ann.p2.price - ann.p1.price;
      return (
        <g
          key={ann.id}
          data-drawing-item="true"
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <g opacity={annOpacity}>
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
                    strokeWidth={Math.max(1.2, strokeWidth * 0.7)}
                    strokeDasharray={dashArray ?? '4 2'}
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
          {showHandles && (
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

    if (ann.kind === 'MEASURE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const rawMinX = Math.min(a.x, b.x);
      const rawMaxX = Math.max(a.x, b.x);
      if ((rawMaxX < -6 || rawMinX > svgWidth + 6) && !isPreview) {
        return renderOffRangeEdgeBadge(
          rawMaxX < 0 ? 'left' : 'right',
          ann.p2.price,
          'Range'
        );
      }
      const x = Math.max(-240, rawMinX);
      const y = Math.min(a.y, b.y);
      const w = Math.max(Math.min(svgWidth + 240, rawMaxX) - x, 4);
      const h = Math.max(Math.abs(b.y - a.y), 4);
      const diff = ann.p2.price - ann.p1.price;
      const pct = ann.p1.price !== 0 ? (diff / ann.p1.price) * 100 : 0;
      const barCount = Math.max(
        1,
        Math.round(Math.abs(resolveEffectiveLogical(ann.p2) - resolveEffectiveLogical(ann.p1)))
      );
      const isUp = diff >= 0;
      const color = ann.color ?? (isUp ? '#16A34A' : '#EF4444');
      return (
        <g
          key={ann.id}
          data-drawing-item="true"
          className={interactiveCls}
          onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
        >
          <g opacity={annOpacity}>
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
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={5}
                fill="#FFFFFF"
                stroke={color}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={5}
                fill="#FFFFFF"
                stroke={color}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p2')}
              />
            </>
          )}
        </g>
      );
    }

    if (ann.kind === 'BRUSH') {
      const pts = ann.points
        .map((p) => anchorToPixel(p))
        .filter((p): p is { x: number; y: number } => p !== null);
      if (pts.length < 2) return null;
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      if ((maxX < -6 || minX > svgWidth + 6) && !isPreview) {
        return renderOffRangeEdgeBadge(
          maxX < 0 ? 'left' : 'right',
          ann.points[ann.points.length - 1].price,
          'Brush'
        );
      }
      const d = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={14}
            strokeLinecap="round"
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <path
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeOpacity={annOpacity}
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
      if ((pos.x + width < -6 || pos.x > svgWidth + 6) && !isPreview) {
        return renderOffRangeEdgeBadge(
          pos.x < 0 ? 'left' : 'right',
          ann.anchor.price,
          displayText
        );
      }
      const fillColor = ann.color ?? '#0F172A';
      return (
        <g
          key={ann.id}
          data-drawing-item="true"
          opacity={annOpacity}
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

    if (ann.kind === 'HORIZONTAL_RAY') {
      const pos = anchorToPixel(ann.anchor);
      if (!pos) return null;
      const startX = Math.max(-24, pos.x);
      if (startX > svgWidth + 8 && !isPreview) {
        return renderOffRangeEdgeBadge('right', ann.anchor.price, 'H-Ray');
      }
      const textLabel = ann.label?.trim()
        ? `${ann.label.trim()} · ${ann.anchor.price.toFixed(2)}`
        : ann.anchor.price.toFixed(2);
      const pillW = Math.max(textLabel.length * 6.5 + 14, 58);
      const pillX = Math.max(
        10,
        Math.min(pos.x + 12, Math.max(10, svgWidth - pillW - 10))
      );
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={startX}
            x2={svgWidth}
            y1={pos.y}
            y2={pos.y}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={startX}
              x2={svgWidth}
              y1={pos.y}
              y2={pos.y}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.9 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <rect
              x={pillX}
              y={pos.y - 22}
              width={pillW}
              height={17}
              rx={3}
              fill={strokeColor}
              opacity={0.92}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <text
              x={pillX + pillW / 2}
              y={pos.y - 10}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {textLabel}
            </text>
          </g>
          {showHandles && (
            <circle
              cx={Math.max(6, Math.min(pos.x, svgWidth - 6))}
              cy={pos.y}
              r={isSelected ? 5.2 : 3.6}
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
          )}
        </g>
      );
    }

    if (ann.kind === 'VERTICAL') {
      const pos = anchorToPixel(ann.anchor);
      if (!pos) return null;
      const idx = resolveAnchorBarIndex(ann.anchor);
      const timeLabel =
        ann.label?.trim() ||
        (idx !== null && bars[idx] ? bars[idx].timeLabel : ann.anchor.timeKey || '');
      if ((pos.x < -6 || pos.x > svgWidth + 6) && !isPreview) {
        return renderOffRangeEdgeBadge(
          pos.x < 0 ? 'left' : 'right',
          ann.anchor.price,
          timeLabel || 'V-Line'
        );
      }
      const pillW = Math.max(timeLabel.length * 6.2 + 14, 54);
      const pillX = Math.max(4, Math.min(pos.x - pillW / 2, svgWidth - pillW - 4));
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={pos.x}
            x2={pos.x}
            y1={0}
            y2={svgHeight}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={pos.x}
              x2={pos.x}
              y1={0}
              y2={svgHeight}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.9 : strokeWidth}
              strokeDasharray={dashArray ?? '5 4'}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            {timeLabel && (
              <>
                <rect
                  x={pillX}
                  y={Math.max(4, svgHeight - 24)}
                  width={pillW}
                  height={18}
                  rx={3}
                  fill={strokeColor}
                  opacity={0.94}
                  onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
                />
                <text
                  x={pillX + pillW / 2}
                  y={Math.max(16, svgHeight - 11.5)}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {timeLabel}
                </text>
              </>
            )}
          </g>
          {showHandles && (
            <circle
              cx={pos.x}
              cy={svgHeight * 0.5}
              r={isSelected ? 5.2 : 3.5}
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={1.8}
              className={
                !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                  ? 'cursor-ew-resize'
                  : undefined
              }
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
            />
          )}
        </g>
      );
    }

    if (ann.kind === 'CROSS_LINE') {
      const pos = anchorToPixel(ann.anchor);
      if (!pos) return null;
      const idx = resolveAnchorBarIndex(ann.anchor);
      const timeLabel =
        idx !== null && bars[idx] ? bars[idx].timeLabel : ann.anchor.timeKey || '';
      const priceLabel = ann.anchor.price.toFixed(2);
      const priceW = Math.max(priceLabel.length * 6.5 + 14, 56);
      const timeW = Math.max(timeLabel.length * 6.2 + 14, 54);
      const timeX = Math.max(4, Math.min(pos.x - timeW / 2, svgWidth - timeW - 4));
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={0}
            x2={svgWidth}
            y1={pos.y}
            y2={pos.y}
            stroke="transparent"
            strokeWidth={12}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <line
            x1={pos.x}
            x2={pos.x}
            y1={0}
            y2={svgHeight}
            stroke="transparent"
            strokeWidth={12}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={0}
              x2={svgWidth}
              y1={pos.y}
              y2={pos.y}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray ?? '5 4'}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={pos.x}
              x2={pos.x}
              y1={0}
              y2={svgHeight}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray ?? '5 4'}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <rect x={8} y={pos.y - 9.5} width={priceW} height={18} rx={3} fill={strokeColor} opacity={0.94} />
            <text
              x={8 + priceW / 2}
              y={pos.y + 3}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {priceLabel}
            </text>
            {timeLabel && (
              <>
                <rect x={timeX} y={Math.max(4, svgHeight - 24)} width={timeW} height={18} rx={3} fill={strokeColor} opacity={0.94} />
                <text
                  x={timeX + timeW / 2}
                  y={Math.max(16, svgHeight - 11.5)}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {timeLabel}
                </text>
              </>
            )}
          </g>
          {showHandles && (
            <circle
              cx={pos.x}
              cy={pos.y}
              r={isSelected ? 5.2 : 3.8}
              fill="#FFFFFF"
              stroke={strokeColor}
              strokeWidth={1.8}
              className={
                !isPreview && activeTool === 'CROSSHAIR' && !lockAll && !ann.locked
                  ? 'cursor-move'
                  : undefined
              }
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
            />
          )}
        </g>
      );
    }

    if (ann.kind === 'EXTENDED_LINE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const proj = projectInfiniteRayOrLine(a.x, a.y, b.x, b.y, true, svgWidth, svgHeight);
      const x1 = proj.x1;
      const y1 = proj.y1;
      const x2 = proj.x2;
      const y2 = proj.y2;
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            {ann.label && (
              <text
                x={Math.max(24, Math.min((a.x + b.x) / 2, svgWidth - 24))}
                y={Math.max(16, Math.min((a.y + b.y) / 2 - 7, svgHeight - 16))}
                textAnchor="middle"
                fill={strokeColor}
                fontSize="11"
                fontWeight="700"
              >
                {ann.label}
              </text>
            )}
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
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
                r={isSelected ? 5.2 : 3.5}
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
            </>
          )}
        </g>
      );
    }

    if (ann.kind === 'INFO_LINE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const clipped = clipSegmentToXBounds(a.x, a.y, b.x, b.y, -240, svgWidth + 240);
      if (!clipped.visible && !isPreview) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.p2.price,
          'Info'
        );
      }
      const diff = ann.p2.price - ann.p1.price;
      const pct = ann.p1.price !== 0 ? (diff / ann.p1.price) * 100 : 0;
      const barCount = Math.max(
        0,
        Math.round(Math.abs(resolveEffectiveLogical(ann.p2) - resolveEffectiveLogical(ann.p1)))
      );
      const angleDeg = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
      const line1 = `${diff >= 0 ? '+' : ''}${diff.toFixed(2)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
      const line2 = `${barCount} bars · ${angleDeg.toFixed(1)}°`;
      const boxW = Math.max(line1.length * 6.5, line2.length * 6.5) + 18;
      const boxX = Math.max(
        8,
        Math.min((clipped.x1 + clipped.x2) / 2 - boxW / 2, svgWidth - boxW - 8)
      );
      const boxY = Math.max(
        8,
        Math.min((clipped.y1 + clipped.y2) / 2 - 44, svgHeight - 46)
      );
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={clipped.x1}
            y1={clipped.y1}
            x2={clipped.x2}
            y2={clipped.y2}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={clipped.x1}
              y1={clipped.y1}
              x2={clipped.x2}
              y2={clipped.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <rect
              x={boxX}
              y={boxY}
              width={boxW}
              height={36}
              rx={5}
              fill={isDark ? '#151a24' : '#0f172a'}
              fillOpacity={0.94}
              stroke={strokeColor}
              strokeWidth={1.1}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <text
              x={boxX + 9}
              y={boxY + 14}
              fill={diff >= 0 ? '#34d399' : '#f87171'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {line1}
            </text>
            <text
              x={boxX + 9}
              y={boxY + 28}
              fill="#cbd5e1"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              {line2}
            </text>
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={isSelected ? 5.2 : 3.5}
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

    if (ann.kind === 'TREND_ANGLE') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const clipped = clipSegmentToXBounds(a.x, a.y, b.x, b.y, -240, svgWidth + 240);
      if (!clipped.visible && !isPreview) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.p2.price,
          'Angle'
        );
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const radius = Math.min(34, Math.max(16, dist * 0.4));
      const baseLen = Math.max(46, Math.min(90, Math.abs(dx) * 0.65 + 24));
      const baseSign = dx >= 0 ? 1 : -1;
      const theta = Math.atan2(dy, dx);
      const baseTheta = baseSign > 0 ? 0 : Math.PI;
      const endArcX = a.x + Math.cos(theta) * radius;
      const endArcY = a.y + Math.sin(theta) * radius;
      const startArcX = a.x + Math.cos(baseTheta) * radius;
      const startArcY = a.y;
      const sweepFlag =
        baseSign > 0 ? (dy < 0 ? 0 : 1) : dy < 0 ? 1 : 0;
      const angleDeg = (Math.atan2(-dy, Math.abs(dx) < 0.001 ? 0.001 : dx) * 180) / Math.PI;
      const angleText = `${angleDeg >= 0 ? '+' : ''}${angleDeg.toFixed(1)}°`;
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <line
            x1={clipped.x1}
            y1={clipped.y1}
            x2={clipped.x2}
            y2={clipped.y2}
            stroke="transparent"
            strokeWidth={14}
            pointerEvents="stroke"
            onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
          />
          <g opacity={annOpacity}>
            <line
              x1={a.x}
              y1={a.y}
              x2={a.x + baseSign * baseLen}
              y2={a.y}
              stroke={strokeColor}
              strokeOpacity={0.55}
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
            {dist > 8 && (
              <path
                d={`M ${startArcX.toFixed(1)} ${startArcY.toFixed(1)} A ${radius.toFixed(
                  1
                )} ${radius.toFixed(1)} 0 0 ${sweepFlag} ${endArcX.toFixed(1)} ${endArcY.toFixed(
                  1
                )}`}
                fill="none"
                stroke={strokeColor}
                strokeOpacity={0.85}
                strokeWidth={1.4}
              />
            )}
            <line
              x1={clipped.x1}
              y1={clipped.y1}
              x2={clipped.x2}
              y2={clipped.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <rect
              x={a.x + baseSign * (radius + 6) - (baseSign < 0 ? 48 : 0)}
              y={a.y + (dy < 0 ? -20 : 6)}
              width={48}
              height={17}
              rx={3}
              fill={isDark ? '#151a24' : '#0f172a'}
              stroke={strokeColor}
              strokeWidth={1}
            />
            <text
              x={a.x + baseSign * (radius + 6) + (baseSign < 0 ? -24 : 24)}
              y={a.y + (dy < 0 ? -8.5 : 17.5)}
              textAnchor="middle"
              fill="#FBBF24"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {angleText}
            </text>
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={isSelected ? 5.2 : 3.5}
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

    if (ann.kind === 'REGRESSION_TREND') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      if (!a || !b) return null;
      const effLog1 = resolveEffectiveLogical(ann.p1);
      const effLog2 = resolveEffectiveLogical(ann.p2);
      if (
        (Math.max(a.x, b.x) < -6 || Math.min(a.x, b.x) > svgWidth + 6) &&
        !isPreview
      ) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.p2.price,
          'Reg'
        );
      }
      const reg = computeLinearRegressionChannel(
        effLog1,
        effLog2,
        ann.p1.price,
        ann.p2.price,
        bars
      );
      const startX =
        bars[reg.startIdx] &&
        anchorToPixel({
          logical: reg.startIdx,
          price: reg.startMidPrice,
          timeSec: bars[reg.startIdx].timeSec,
          timeKey: bars[reg.startIdx].timeKey,
        })?.x;
      const endX =
        bars[reg.endIdx] &&
        anchorToPixel({
          logical: reg.endIdx,
          price: reg.endMidPrice,
          timeSec: bars[reg.endIdx].timeSec,
          timeKey: bars[reg.endIdx].timeKey,
        })?.x;
      const x1 = startX ?? Math.min(a.x, b.x);
      const x2 = endX ?? Math.max(a.x, b.x);
      const ym1 = priceToY(reg.startMidPrice);
      const ym2 = priceToY(reg.endMidPrice);
      const yu1 = priceToY(reg.startMidPrice + reg.bandOffset);
      const yu2 = priceToY(reg.endMidPrice + reg.bandOffset);
      const yl1 = priceToY(reg.startMidPrice - reg.bandOffset);
      const yl2 = priceToY(reg.endMidPrice - reg.bandOffset);
      if (
        ym1 === null ||
        ym2 === null ||
        yu1 === null ||
        yu2 === null ||
        yl1 === null ||
        yl2 === null
      ) {
        return null;
      }
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <g opacity={annOpacity}>
            <polygon
              points={`${x1},${yu1} ${x2},${yu2} ${x2},${yl2} ${x1},${yl1}`}
              fill={strokeColor}
              fillOpacity={isSelected ? 0.16 : 0.1}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={x1}
              y1={yu1}
              x2={x2}
              y2={yu2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.7 : Math.max(1.4, strokeWidth)}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={x1}
              y1={ym1}
              x2={x2}
              y2={ym2}
              stroke="#F43F5E"
              strokeWidth={1.35}
              strokeDasharray="4 4"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={x1}
              y1={yl1}
              x2={x2}
              y2={yl2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.7 : Math.max(1.4, strokeWidth)}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <text
              x={x2 - 4}
              y={yu2 - 6}
              textAnchor="end"
              fill={strokeColor}
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {`Reg ±2σ · R=${reg.pearsonR.toFixed(2)}`}
            </text>
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={isSelected ? 5.2 : 3.5}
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

    if (ann.kind === 'FLAT_CHANNEL') {
      const a = anchorToPixel(ann.p1);
      const b = anchorToPixel(ann.p2);
      const flatY = priceToY(ann.flatPrice);
      if (!a || !b || flatY === null) return null;
      const baseSeg = clipSegmentToXBounds(a.x, a.y, b.x, b.y, -240, svgWidth + 240);
      if (!baseSeg.visible && !isPreview) {
        return renderOffRangeEdgeBadge(
          Math.max(a.x, b.x) < 0 ? 'left' : 'right',
          ann.flatPrice,
          'Flat Ch'
        );
      }
      const midX = (baseSeg.x1 + baseSeg.x2) * 0.5;
      const mid1Y = (baseSeg.y1 + flatY) * 0.5;
      const mid2Y = (baseSeg.y2 + flatY) * 0.5;
      return (
        <g key={ann.id} data-drawing-item="true" className={interactiveCls}>
          <g opacity={annOpacity}>
            <polygon
              points={`${baseSeg.x1},${baseSeg.y1} ${baseSeg.x2},${baseSeg.y2} ${baseSeg.x2},${flatY} ${baseSeg.x1},${flatY}`}
              fill={strokeColor}
              fillOpacity={isSelected ? 0.16 : 0.09}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={mid1Y}
              x2={baseSeg.x2}
              y2={mid2Y}
              stroke={strokeColor}
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="4 4"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={baseSeg.y1}
              x2={baseSeg.x2}
              y2={baseSeg.y2}
              stroke="transparent"
              strokeWidth={12}
              pointerEvents="stroke"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={baseSeg.y1}
              x2={baseSeg.x2}
              y2={baseSeg.y2}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'move')}
            />
            <line
              x1={baseSeg.x1}
              y1={flatY}
              x2={baseSeg.x2}
              y2={flatY}
              stroke="transparent"
              strokeWidth={12}
              pointerEvents="stroke"
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'offset')}
            />
            <line
              x1={baseSeg.x1}
              y1={flatY}
              x2={baseSeg.x2}
              y2={flatY}
              stroke={strokeColor}
              strokeWidth={isSelected ? strokeWidth + 0.8 : strokeWidth}
              strokeDasharray={dashArray}
              onPointerDown={(e) => startAnnotationDrag(e, ann, 'offset')}
            />
            {ann.label && (
              <text
                x={midX}
                y={Math.min(baseSeg.y1, baseSeg.y2, flatY) - 8}
                textAnchor="middle"
                fill={strokeColor}
                fontSize="11"
                fontWeight="700"
              >
                {ann.label}
              </text>
            )}
          </g>
          {showHandles && (
            <>
              <circle
                cx={a.x}
                cy={a.y}
                r={isSelected ? 5.2 : 3.5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p1')}
              />
              <circle
                cx={b.x}
                cy={b.y}
                r={isSelected ? 5.2 : 3.5}
                fill="#FFFFFF"
                stroke={strokeColor}
                strokeWidth={1.8}
                onPointerDown={(e) => startAnnotationDrag(e, ann, 'p2')}
              />
              <circle
                cx={midX}
                cy={flatY}
                r={isSelected ? 5 : 3.4}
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
            </>
          )}
        </g>
      );
    }

    return null;
  };

  const selectedAnchorPos = selectedAnnotation
    ? getAnnotationCenterPixel(selectedAnnotation)
    : null;

  const activeToolHint = (() => {
    const matched = ALL_LINE_CHANNEL_TOOLS.find((t) => t.id === activeTool);
    if (matched) {
      if (
        activeTool === 'HORIZONTAL' ||
        activeTool === 'HORIZONTAL_RAY' ||
        activeTool === 'VERTICAL' ||
        activeTool === 'CROSS_LINE'
      ) {
        return matched.hint;
      }
      return draftAnchor ? 'Click second point to finish' : matched.hint;
    }
    if (activeTool === 'TEXT') return 'Click chart to place Text Note';
    if (activeTool === 'BRUSH') return 'Click and drag to sketch';
    return draftAnchor ? 'Click second point to finish' : 'Click start point on chart';
  })();

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      <svg
        ref={svgRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoverAnchor(null)}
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
          {activeToolHint}
          {magnetEnabled && ' · Magnet ON'}
        </div>
      )}

      {/* Floating Properties Toolbar when a drawing is selected */}
      {selectedAnnotation && selectedAnchorPos && activeTool === 'CROSSHAIR' && (() => {
        const activeColor = selectedAnnotation.color ?? '#2563EB';
        const opacityPct = Math.round(
          Math.max(0.1, Math.min(1, selectedAnnotation.opacity ?? 1)) * 100
        );
        const placeBelow = selectedAnchorPos.y < 68;
        const toolbarTop = placeBelow
          ? Math.min(selectedAnchorPos.y + 18, Math.max(svgHeight - 54, 10))
          : Math.max(10, Math.min(selectedAnchorPos.y - 50, Math.max(svgHeight - 54, 10)));

        return (
          <div
            data-drawing-toolbar="true"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: `${Math.max(
                10,
                Math.min(selectedAnchorPos.x - 195, Math.max(svgWidth - 460, 12))
              )}px`,
              top: `${toolbarTop}px`,
            }}
            className={`pointer-events-auto absolute z-30 flex flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5 shadow-xl ${
              isDark
                ? 'border-slate-700 bg-[#151a24]/95 text-slate-100'
                : 'border-slate-200 bg-white/95 text-slate-800'
            }`}
          >
            {/* Color Picker Popup Trigger (Color Swatches Grid + Opacity Slider %) */}
            <div data-color-picker-area="true" className="relative">
              <button
                type="button"
                title={`Color & Opacity (${opacityPct}%)`}
                aria-label="Color and Opacity picker"
                aria-expanded={colorPickerOpen}
                onClick={() => setColorPickerOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  colorPickerOpen
                    ? 'border-[#f97316] bg-[#f97316]/10'
                    : isDark
                    ? 'border-slate-700 bg-[#0d1117] text-slate-200 hover:border-slate-500'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-400'
                }`}
              >
                <span
                  style={{ backgroundColor: activeColor, opacity: opacityPct / 100 }}
                  className="h-3.5 w-3.5 rounded-sm border border-slate-400/60"
                />
                <span className="font-mono text-[10px]">{opacityPct}%</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>

              {colorPickerOpen && (
                <div
                  data-color-picker-area="true"
                  className={`absolute left-0 z-40 w-[216px] rounded-lg border p-2.5 shadow-2xl ${
                    placeBelow ? 'top-full mt-1.5' : 'top-full mt-1.5'
                  } ${
                    isDark
                      ? 'border-slate-700 bg-[#151a24] text-slate-200'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Line Color
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {COLOR_GRID_SWATCHES.map((s) => {
                      const active = activeColor.toLowerCase() === s.hex.toLowerCase();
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
                          className={`h-6 w-6 rounded border transition-transform ${
                            active
                              ? 'scale-110 ring-2 ring-[#f97316] ring-offset-1'
                              : 'border-slate-500/40 hover:scale-105'
                          }`}
                        />
                      );
                    })}
                  </div>

                  <div className="mt-2.5 border-t border-slate-700/40 pt-2">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-semibold">
                      <span className="text-slate-400">Opacity</span>
                      <span className="font-mono">{opacityPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={opacityPct}
                      aria-label="Drawing opacity percentage"
                      onChange={(e) =>
                        onUpdateAnnotation(selectedAnnotation.id, {
                          opacity: Number(e.target.value) / 100,
                        })
                      }
                      className="h-1.5 w-full cursor-pointer accent-[#f97316]"
                    />
                  </div>
                </div>
              )}
            </div>

            <span
              className={`h-4 w-px ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`}
            />

            {/* Line Width 1px-4px */}
            <div className="flex items-center gap-0.5">
              {([1, 2, 3, 4] as const).map((w) => {
                const active = (selectedAnnotation.lineWidth ?? 2) === w;
                return (
                  <button
                    key={w}
                    type="button"
                    title={`${w}px line width`}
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
                  ['dashed', 'Dashed'],
                  ['dotted', 'Dotted'],
                ] as const
              ).map(([st, lbl]) => {
                const active = (selectedAnnotation.lineStyle ?? 'solid') === st;
                return (
                  <button
                    key={st}
                    type="button"
                    title={`${lbl} line style`}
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
              className={`w-20 rounded border px-1.5 py-0.5 text-[11px] focus:outline-none ${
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
        );
      })()}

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
