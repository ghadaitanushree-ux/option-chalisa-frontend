import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Columns2,
  Columns3,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  Minimize2,
  Minus,
  Moon,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {
  ExpiryOption,
  FeedConfig,
  FeedMode,
  LiveConnectionStatus,
  LiveQuoteSnapshot,
  OptionChainRow,
  OptionType,
  TradeSide,
} from '../types/options';
import { FnoInstrument } from '../data/fnoInstruments';
import { getATMStrike } from '../utils/strategyMath';
import {
  getBackendRateLimitInfo,
  subscribeBackendRateLimit,
} from '../utils/backendConfig';
import {
  CandleBar,
  CandleInstrumentMode,
  CandleTimeframe,
  ChartIndicatorConfig,
  ChartLayoutMode,
  ChartSelectionTarget,
  ChartThemeMode,
  DEFAULT_PANE_INDICATORS,
  DRAWING_SHORTCUT_MAP,
  LiveBiasTickSample,
  LiveChainHistorySample,
  MARKET_BIAS_INDICES,
  MARKET_BIAS_SYNC_COOLDOWN_MS,
  MarketBiasIndexSymbol,
  CHART_RANGE_PRESETS,
  ChartRangePreset,
  QUICK_TIMEFRAMES,
  buildMarketBiasSummary,
  formatIndicatorLabel,
  getTop15ConstituentSymbols,
  loadPersistedChartAnnotationsMap,
  loadPinnedTimeframes,
  loadSavedChartTimeframe,
  markMarketBiasConstituentsSynced,
  mergeScannerIndicatorsIntoPane,
  persistChartAnnotationsMap,
  persistChartTimeframe,
  persistPinnedTimeframes,
  resolveMarketBiasIndex,
  shouldSyncMarketBiasConstituents,
} from '../utils/chartEngine';
import { ChartAnnotation, DrawingTool, DrawingToolbar } from './ChartDrawingOverlay';
import { ChartPane, ChartPaneConfig } from './ChartPane';
import { SmartTimeframeDropdown } from './SmartTimeframeDropdown';
import { IndicatorsModal } from './IndicatorsModal';
import { MarketBiasPanel } from './MarketBiasPanel';

export type { ChartSelectionTarget, CandleInstrumentMode, CandleTimeframe };

export interface FloatingWindowControls {
  isMaximized: boolean;
  alwaysFullscreen?: boolean;
  onToggleAlwaysFullscreen?: (next: boolean) => void;
  onOpenSettings?: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onStartDrag?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

interface LiveCandlestickChartProps {
  symbol: string;
  instruments?: FnoInstrument[];
  onChangeSymbol?: (symbol: string) => void;
  spot: number;
  prevClose: number;
  futPrice: number;
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  onSelectExpiry: (id: string) => void;
  feedMode: FeedMode;
  feedConfig: FeedConfig;
  liveStatus: LiveConnectionStatus;
  chartTarget: ChartSelectionTarget | null;
  onAddLeg: (side: TradeSide, type: OptionType, strike: number, ltp: number) => void;
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  onSyncSymbols?: (symbols: string[]) => void;
  variant?: 'embedded' | 'floating';
  windowControls?: FloatingWindowControls;
}

const LAYOUT_OPTIONS: {
  id: ChartLayoutMode;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: '1', label: '1 Chart', shortLabel: '1', icon: Square },
  { id: '2', label: '2 Split (Side-by-Side)', shortLabel: '2', icon: Columns2 },
  { id: '3', label: '3 Split (3 Columns)', shortLabel: '3', icon: Columns3 },
  { id: '4', label: '4 Grid (2x2)', shortLabel: '4', icon: LayoutGrid },
];

function cloneDefaultIndicators(): ChartIndicatorConfig[] {
  return DEFAULT_PANE_INDICATORS.map((ind) => ({ ...ind }));
}

export const LiveCandlestickChart: React.FC<LiveCandlestickChartProps> = ({
  symbol,
  instruments = [],
  spot,
  prevClose,
  futPrice,
  chain,
  expiries,
  selectedExpiryId,
  feedMode,
  feedConfig,
  liveStatus,
  chartTarget,
  onAddLeg,
  liveQuotesBySymbol = {},
  onSyncSymbols,
  variant = 'embedded',
  windowControls,
}) => {
  const atm = useMemo(() => getATMStrike(spot, chain), [spot, chain]);

  const [layoutMode, setLayoutMode] = useState<ChartLayoutMode>('1');
  const [theme, setTheme] = useState<ChartThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('option_chalisa_chart_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [pinnedTimeframes, setPinnedTimeframes] = useState<CandleTimeframe[]>(() =>
    loadPinnedTimeframes()
  );

  const [panes, setPanes] = useState<ChartPaneConfig[]>(() => {
    const initialMode: CandleInstrumentMode =
      chartTarget?.mode === 'OPTION'
        ? chartTarget.optionType ?? 'CE'
        : chartTarget?.mode ?? 'SPOT';
    const initialTimeframe: CandleTimeframe =
      chartTarget?.timeframe ?? loadSavedChartTimeframe();
    if (chartTarget?.timeframe) {
      persistChartTimeframe(chartTarget.timeframe);
    }
    const initialMerge =
      chartTarget?.scannerIndicators &&
      chartTarget.scannerIndicators.length > 0
        ? mergeScannerIndicatorsIntoPane(
            cloneDefaultIndicators(),
            chartTarget.scannerIndicators
          )
        : {
            indicators: cloneDefaultIndicators(),
            scannerLinkedIds: [] as string[],
          };
    const secondarySymbol = symbol === 'NIFTY' ? 'BANKNIFTY' : 'NIFTY';
    const persistedAnnotationsMap =
      loadPersistedChartAnnotationsMap<ChartAnnotation>();
    return [
      {
        id: 'pane-1',
        symbol,
        instrumentMode: initialMode,
        strike: chartTarget?.strike ?? atm,
        expiryId: selectedExpiryId,
        timeframe: initialTimeframe,
        indicators: initialMerge.indicators,
        scannerLinkedIds: initialMerge.scannerLinkedIds,
        showOiProfile: false,
        annotations: [],
        annotationsByKey: persistedAnnotationsMap,
      },
      {
        id: 'pane-2',
        symbol: secondarySymbol,
        instrumentMode: 'SPOT',
        strike: 0,
        expiryId: '',
        timeframe: initialTimeframe,
        indicators: cloneDefaultIndicators(),
        showOiProfile: false,
        annotations: [],
        annotationsByKey: persistedAnnotationsMap,
      },
      {
        id: 'pane-3',
        symbol,
        instrumentMode: 'CE',
        strike: atm,
        expiryId: selectedExpiryId,
        timeframe: initialTimeframe,
        indicators: cloneDefaultIndicators(),
        showOiProfile: false,
        annotations: [],
        annotationsByKey: persistedAnnotationsMap,
      },
      {
        id: 'pane-4',
        symbol,
        instrumentMode: 'PE',
        strike: atm,
        expiryId: selectedExpiryId,
        timeframe: initialTimeframe,
        indicators: cloneDefaultIndicators(),
        showOiProfile: false,
        annotations: [],
        annotationsByKey: persistedAnnotationsMap,
      },
    ];
  });

  const [activePaneId, setActivePaneId] = useState<string>('pane-1');
  const [activeTool, setActiveTool] = useState<DrawingTool>('CROSSHAIR');
  const [magnetEnabled, setMagnetEnabled] = useState<boolean>(false);
  const [lockAllDrawings, setLockAllDrawings] = useState<boolean>(false);
  const [hideDrawings, setHideDrawings] = useState<boolean>(false);
  const [isIndicatorsOpen, setIsIndicatorsOpen] = useState<boolean>(false);
  const [isMarketBiasOpen, setIsMarketBiasOpen] = useState<boolean>(false);
  const [isMarketBiasExpanded, setIsMarketBiasExpanded] = useState<boolean>(false);
  const [biasIndexSymbol, setBiasIndexSymbol] = useState<MarketBiasIndexSymbol>(() =>
    resolveMarketBiasIndex(symbol)
  );
  const [activeBarsState, setActiveBarsState] = useState<{
    symbol: string;
    bars: CandleBar[];
  }>({ symbol, bars: [] });
  const [liveChainHistory, setLiveChainHistory] = useState<
    LiveChainHistorySample[]
  >([]);
  const [liveBiasHistory, setLiveBiasHistory] = useState<
    LiveBiasTickSample[]
  >([]);
  const [fitNonce, setFitNonce] = useState<number>(0);
  const [selectedRange, setSelectedRange] = useState<ChartRangePreset | null>(null);
  const [rangeNonce, setRangeNonce] = useState<number>(0);
  const [showFullscreenNotice, setShowFullscreenNotice] = useState<boolean>(true);
  const [istClock, setIstClock] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  );

  const [rateLimitSec, setRateLimitSec] = useState<number>(() => {
    const info = getBackendRateLimitInfo(feedConfig.restUrl);
    return info.limited ? Math.ceil(info.remainingMs / 1000) : 0;
  });

  const isDark = theme === 'dark';

  useEffect(() => {
    const updateLimit = () => {
      const info = getBackendRateLimitInfo(feedConfig.restUrl);
      setRateLimitSec(info.limited ? Math.ceil(info.remainingMs / 1000) : 0);
    };
    updateLimit();
    const unsub = subscribeBackendRateLimit(updateLimit);
    const timer = window.setInterval(updateLimit, 1000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [feedConfig.restUrl]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIstClock(
        new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // TradingView-style keyboard shortcuts for Lines & Channels (Alt + T/H/J/V/C) & Escape
  useEffect(() => {
    const codeMap: Record<string, DrawingTool> = {
      KeyT: 'TRENDLINE',
      KeyH: 'HORIZONTAL',
      KeyJ: 'HORIZONTAL_RAY',
      KeyV: 'VERTICAL',
      KeyC: 'CROSS_LINE',
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        setActiveTool((prev) => (prev !== 'CROSSHAIR' ? 'CROSSHAIR' : prev));
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const keyLower = e.key.toLowerCase();
        const mapped =
          DRAWING_SHORTCUT_MAP[keyLower] ?? codeMap[e.code];
        if (mapped) {
          e.preventDefault();
          setActiveTool(mapped);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sync external chartTarget (e.g. Option Chain B/S strike chart or Scanner Chart click) into active pane
  const lastTargetNonceRef = useRef<number | null>(
    chartTarget?.nonce ?? null
  );
  useEffect(() => {
    if (!chartTarget) return;
    if (lastTargetNonceRef.current === chartTarget.nonce) return;
    lastTargetNonceRef.current = chartTarget.nonce;

    const nextMode: CandleInstrumentMode =
      chartTarget.mode === 'OPTION'
        ? chartTarget.optionType ?? 'CE'
        : chartTarget.mode;
    const specs = chartTarget.scannerIndicators;
    if (chartTarget.timeframe) {
      persistChartTimeframe(chartTarget.timeframe);
    }

    setPanes((prev) =>
      prev.map((p) => {
        if (p.id !== activePaneId) return p;
        if (specs && specs.length > 0) {
          const merged = mergeScannerIndicatorsIntoPane(p.indicators, specs);
          return {
            ...p,
            symbol,
            instrumentMode: nextMode,
            strike: chartTarget.strike ?? p.strike ?? atm,
            expiryId: selectedExpiryId || p.expiryId,
            timeframe: chartTarget.timeframe ?? p.timeframe,
            indicators: merged.indicators,
            scannerLinkedIds: merged.scannerLinkedIds,
          };
        }
        return {
          ...p,
          symbol,
          instrumentMode: nextMode,
          strike: chartTarget.strike ?? p.strike ?? atm,
          expiryId: selectedExpiryId || p.expiryId,
          timeframe: chartTarget.timeframe ?? p.timeframe,
          scannerLinkedIds: [],
        };
      })
    );
  }, [chartTarget, activePaneId, symbol, atm, selectedExpiryId]);

  const prevAppSymbolRef = useRef<string>(symbol);
  useEffect(() => {
    if (prevAppSymbolRef.current === symbol) return;
    prevAppSymbolRef.current = symbol;
    setPanes((prev) =>
      prev.map((p) =>
        p.id === 'pane-1'
          ? { ...p, symbol, strike: 0, expiryId: selectedExpiryId || '' }
          : p
      )
    );
  }, [symbol, selectedExpiryId]);

  const visibleCount = Number(layoutMode);
  const visiblePanes = useMemo(
    () => panes.slice(0, visibleCount),
    [panes, visibleCount]
  );

  // Ensure activePaneId is always one of the visible panes
  useEffect(() => {
    if (!visiblePanes.some((p) => p.id === activePaneId)) {
      setActivePaneId(visiblePanes[0]?.id ?? 'pane-1');
    }
  }, [visiblePanes, activePaneId]);

  const activePane =
    visiblePanes.find((p) => p.id === activePaneId) ?? visiblePanes[0];

  // Auto-sync Market Bias index when active pane switches to another index
  useEffect(() => {
    const upper = activePane.symbol.toUpperCase();
    if ((MARKET_BIAS_INDICES as string[]).includes(upper)) {
      setBiasIndexSymbol(upper as MarketBiasIndexSymbol);
    }
  }, [activePane.symbol]);

  const activePcr = useMemo(() => {
    if (chain.length === 0) return 1.0;
    let totalCe = 0;
    let totalPe = 0;
    for (const r of chain) {
      totalCe += r.call.oi;
      totalPe += r.put.oi;
    }
    return totalCe > 0 ? Number((totalPe / totalCe).toFixed(2)) : 1.0;
  }, [chain]);

  // Capture rolling Option Chain snapshots for real-time 5m/10m/15m/1H OI & IV change diffs
  useEffect(() => {
    if (chain.length === 0 || spot <= 0) return;
    let totalCeOi = 0;
    let totalPeOi = 0;
    let totalCeOiChg = 0;
    let totalPeOiChg = 0;
    for (const r of chain) {
      totalCeOi += r.call.oi;
      totalPeOi += r.put.oi;
      totalCeOiChg += r.call.oiChange;
      totalPeOiChg += r.put.oiChange;
    }
    const atmRow = chain.find((r) => r.strike === atm) || chain[0];
    const atmCeIv = atmRow?.call.iv ?? 14.8;
    const atmPeIv = atmRow?.put.iv ?? 15.0;
    const atmIv = Number(((atmCeIv + atmPeIv) / 2).toFixed(2));
    const symUpper = symbol.toUpperCase();

    setLiveChainHistory((prev) => {
      const now = Date.now();
      const last = prev[prev.length - 1];
      if (last && last.symbol === symUpper && now - last.timestampMs < 20000) {
        return prev;
      }
      return [
        ...prev.slice(-140),
        {
          timestampMs: now,
          symbol: symUpper,
          spot,
          totalCeOi,
          totalPeOi,
          totalCeOiChg,
          totalPeOiChg,
          atmCeIv,
          atmPeIv,
          atmIv,
        },
      ];
    });
  }, [chain, spot, atm, symbol]);

  // Capture live Top-15 weighted contribution ticks when Market Bias is open
  useEffect(() => {
    if (!isMarketBiasOpen) return;
    const snap = buildMarketBiasSummary({
      indexSymbol: biasIndexSymbol,
      interval: '5m',
      activePaneSymbol: activePane.symbol,
      activeSpot: spot,
      activePrevClose: prevClose,
      chain,
      pcr: activePcr,
      instruments,
      liveQuotesBySymbol,
      feedMode,
    });
    setLiveBiasHistory((prev) => {
      const now = Date.now();
      const last = prev[prev.length - 1];
      if (last && now - last.timestampMs < 25000) return prev;
      return [
        ...prev.slice(-120),
        {
          timestampMs: now,
          contributionPts: snap.totalContributionPts,
          contributionPct: snap.totalWeightedPct,
          indexSpot: snap.indexSpot,
        },
      ];
    });
  }, [
    isMarketBiasOpen,
    biasIndexSymbol,
    activePane.symbol,
    spot,
    prevClose,
    chain,
    activePcr,
    instruments,
    liveQuotesBySymbol,
    feedMode,
  ]);

  // Sync Top 15 heavyweight live quotes cleanly with cooldown & 429 protection
  useEffect(() => {
    if (!isMarketBiasOpen || feedMode !== 'LIVE' || !onSyncSymbols) return;
    const syms = getTop15ConstituentSymbols(biasIndexSymbol);

    const runThrottledSync = () => {
      if (
        shouldSyncMarketBiasConstituents(
          biasIndexSymbol,
          feedMode,
          feedConfig.restUrl
        )
      ) {
        markMarketBiasConstituentsSynced(biasIndexSymbol);
        onSyncSymbols(syms);
      }
    };

    const initialTimer = window.setTimeout(runThrottledSync, 350);
    const interval = window.setInterval(
      runThrottledSync,
      MARKET_BIAS_SYNC_COOLDOWN_MS
    );

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [
    isMarketBiasOpen,
    feedMode,
    onSyncSymbols,
    biasIndexSymbol,
    feedConfig.restUrl,
  ]);

  const handleActiveBarsChange = useCallback(
    (barsSymbol: string, bars: CandleBar[]) => {
      setActiveBarsState({ symbol: barsSymbol, bars });
    },
    []
  );

  const handleUpdatePane = useCallback(
    (paneId: string, updater: (prev: ChartPaneConfig) => ChartPaneConfig) => {
      setPanes((prev) => {
        const target = prev.find((p) => p.id === paneId);
        if (!target) return prev;
        const next = updater(target);
        if (next.timeframe !== target.timeframe) {
          persistChartTimeframe(next.timeframe);
        }
        if (
          next.annotationsByKey &&
          next.annotationsByKey !== target.annotationsByKey
        ) {
          persistChartAnnotationsMap(next.annotationsByKey);
          return prev.map((p) => {
            if (p.id === paneId) return next;
            const sharedList = p.activeAnnotationKey
              ? next.annotationsByKey?.[p.activeAnnotationKey]
              : undefined;
            return sharedList
              ? {
                  ...p,
                  annotationsByKey: next.annotationsByKey,
                  annotations: sharedList,
                }
              : { ...p, annotationsByKey: next.annotationsByKey };
          });
        }
        return prev.map((p) => (p.id === paneId ? next : p));
      });
    },
    []
  );

  const handleSelectTopTimeframe = useCallback(
    (tf: CandleTimeframe) => {
      persistChartTimeframe(tf);
      setPanes((prev) =>
        prev.map((p) =>
          p.id === activePane.id
            ? {
                ...p,
                timeframe: tf,
              }
            : p
        )
      );
    },
    [activePane.id]
  );

  const activeScannerLinkedIds = useMemo(() => {
    const rawIds = activePane.scannerLinkedIds ?? [];
    if (rawIds.length === 0) return [];
    const existingSet = new Set(activePane.indicators.map((i) => i.id));
    return rawIds.filter((id) => existingSet.has(id));
  }, [activePane.scannerLinkedIds, activePane.indicators]);

  const activeScannerIndicatorsVisible = useMemo(() => {
    if (activeScannerLinkedIds.length === 0) return false;
    return activePane.indicators.some(
      (ind) => activeScannerLinkedIds.includes(ind.id) && ind.visible
    );
  }, [activeScannerLinkedIds, activePane.indicators]);

  const activeScannerSummary = useMemo(() => {
    if (activeScannerLinkedIds.length === 0) return '';
    return activePane.indicators
      .filter((ind) => activeScannerLinkedIds.includes(ind.id))
      .map(formatIndicatorLabel)
      .join(', ');
  }, [activeScannerLinkedIds, activePane.indicators]);

  const handleToggleScannerIndicators = useCallback(() => {
    if (activeScannerLinkedIds.length === 0) return;
    const nextVisible = !activeScannerIndicatorsVisible;
    const idSet = new Set(activeScannerLinkedIds);
    handleUpdatePane(activePane.id, (prev) => ({
      ...prev,
      indicators: prev.indicators.map((ind) =>
        idSet.has(ind.id) ? { ...ind, visible: nextVisible } : ind
      ),
    }));
  }, [
    activeScannerLinkedIds,
    activeScannerIndicatorsVisible,
    activePane.id,
    handleUpdatePane,
  ]);

  const handleTogglePinTimeframe = useCallback((tf: CandleTimeframe) => {
    setPinnedTimeframes((prev) => {
      const next = prev.includes(tf)
        ? prev.filter((x) => x !== tf)
        : [...prev, tf];
      persistPinnedTimeframes(next);
      return next;
    });
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next: ChartThemeMode = prev === 'light' ? 'dark' : 'light';
      try {
        window.localStorage.setItem('option_chalisa_chart_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activePaneSummary = activePane
    ? activePane.instrumentMode === 'CE' || activePane.instrumentMode === 'PE'
      ? `${activePane.symbol} ${activePane.strike || atm} ${activePane.instrumentMode}`
      : activePane.instrumentMode === 'FUT'
      ? `${activePane.symbol} FUT`
      : activePane.symbol
    : symbol;

  const gridClass =
    layoutMode === '1'
      ? 'grid-cols-1 grid-rows-1'
      : layoutMode === '2'
      ? 'grid-cols-1 md:grid-cols-2 grid-rows-1'
      : layoutMode === '3'
      ? 'grid-cols-1 lg:grid-cols-3 grid-rows-1'
      : 'grid-cols-1 md:grid-cols-2 grid-rows-2';

  return (
    <section
      aria-label="Pro Multi-Chart Terminal"
      className={`flex flex-col overflow-hidden ${
        variant === 'floating'
          ? 'h-full w-full'
          : 'h-[680px] rounded-lg border border-slate-200 shadow-xs'
      } ${isDark ? 'bg-[#0b0e14] text-slate-100' : 'bg-white text-slate-900'}`}
    >
      {/* Floating Window Top Title Bar */}
      {variant === 'floating' && windowControls && (
        <div
          onMouseDown={windowControls.onStartDrag}
          className={`flex min-h-[44px] shrink-0 items-center justify-between gap-2 px-3 text-white select-none md:min-h-0 md:h-9 md:px-3.5 ${
            isDark ? 'bg-[#151a24] border-b border-slate-800' : 'bg-[#0B66E4]'
          } ${windowControls.isMaximized ? 'cursor-default' : 'cursor-default md:cursor-move'}`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#f97316]" />
            <span className="truncate text-[13px] font-bold tracking-wide">
              OPTION CHALISA · {activePaneSummary}
            </span>
            <span className="hidden shrink-0 text-[11px] font-medium text-white/75 sm:inline">
              · {activePane.timeframe} ·{' '}
              {layoutMode === '1' ? 'Single' : `${layoutMode}-Split`}
            </span>
            {liveStatus === 'CONNECTED' && (
              <span
                title="Live Upstox / Backend WebSocket Connected"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
              />
            )}
          </div>

          <div
            className="flex shrink-0 items-center gap-1"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={windowControls.onMinimize}
              title="Minimize chart window"
              aria-label="Minimize chart window"
              className="hidden h-8 w-8 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/15 hover:text-white md:flex md:h-6 md:w-6"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={windowControls.onToggleMaximize}
              title={windowControls.isMaximized ? 'Restore size' : 'Maximize chart'}
              aria-label={
                windowControls.isMaximized
                  ? 'Restore chart window'
                  : 'Maximize chart window'
              }
              className="hidden h-8 w-8 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/15 hover:text-white md:flex md:h-6 md:w-6"
            >
              {windowControls.isMaximized ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <ExternalLink className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={windowControls.onClose}
              title="Close chart window"
              aria-label="Close chart window"
              className="flex h-9 w-9 items-center justify-center rounded text-white/90 transition-colors hover:bg-rose-600 hover:text-white md:h-6 md:w-6"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Angel One TradeOne-Style Terminal Top Bar (horizontally scrollable on mobile) */}
      <div
        className={`flex shrink-0 flex-nowrap items-center justify-between gap-2 overflow-x-auto whitespace-nowrap border-b px-2.5 py-1.5 text-xs md:flex-wrap md:overflow-visible md:whitespace-normal md:px-3 ${
          isDark
            ? 'border-slate-800 bg-[#11151d] text-slate-200'
            : 'border-slate-200 bg-white text-slate-800'
        }`}
      >
        {/* Left: Active Pane Timeframe Controls, Indicators (fx), OI Profile */}
        <div className="flex shrink-0 flex-nowrap items-center gap-2 md:flex-wrap">
          <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#f97316] whitespace-nowrap">
              {activePaneSummary}
            </span>
            <span className="text-slate-400">·</span>
            <div
              role="group"
              aria-label="Top toolbar timeframes"
              className={`flex shrink-0 items-center gap-0.5 overflow-x-auto whitespace-nowrap rounded border p-0.5 ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117]'
                  : 'border-slate-200 bg-slate-100'
              }`}
            >
              {QUICK_TIMEFRAMES.map((tf) => {
                const active = activePane.timeframe === tf;
                return (
                  <button
                    key={`top-tf-${tf}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectTopTimeframe(tf)}
                    className={`min-h-[34px] shrink-0 rounded px-2 py-0.5 font-mono text-xs font-bold transition-colors md:min-h-0 md:px-1.5 md:text-[11px] ${
                      active
                        ? 'bg-[#f97316] text-white shadow-2xs'
                        : isDark
                        ? 'text-slate-300 hover:bg-[#1e2532] hover:text-white'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>
            <SmartTimeframeDropdown
              value={activePane.timeframe}
              pinned={pinnedTimeframes}
              onChange={handleSelectTopTimeframe}
              onTogglePin={handleTogglePinTimeframe}
              theme={theme}
            />
            <span
              className={`h-4 w-px shrink-0 ${
                isDark ? 'bg-slate-800' : 'bg-slate-200'
              }`}
            />
            <div
              role="group"
              aria-label="Historical lookback range"
              className={`flex shrink-0 items-center gap-0.5 overflow-x-auto whitespace-nowrap rounded border p-0.5 ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117]'
                  : 'border-slate-200 bg-slate-100'
              }`}
            >
              {CHART_RANGE_PRESETS.map((preset) => {
                const active = selectedRange === preset.id;
                return (
                  <button
                    key={`top-range-${preset.id}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedRange(preset.id);
                      setRangeNonce((n) => n + 1);
                    }}
                    className={`min-h-[34px] shrink-0 rounded px-2 py-0.5 font-mono text-xs font-semibold transition-colors md:min-h-0 md:px-1.5 md:text-[11px] ${
                      active
                        ? 'bg-[#1e293b] text-[#fdba74] ring-1 ring-[#f97316]/60'
                        : isDark
                        ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <span
            className={`h-4 w-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}
          />

          <button
            type="button"
            onClick={() => setIsIndicatorsOpen(true)}
            title="Manage Indicators (EMA, SMA, VWAP, Bollinger Bands, RSI, Volume, OI Profile)"
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap md:min-h-0 ${
              isDark
                ? 'border-slate-700 bg-[#1e2532] text-slate-100 hover:border-[#f97316] hover:text-[#fb923c]'
                : 'border-slate-300 bg-white text-slate-800 hover:border-[#f97316] hover:bg-orange-50 hover:text-[#ea580c]'
            }`}
          >
            <Activity className="h-3.5 w-3.5 text-[#f97316]" />
            <span>Indicators (fx)</span>
            <span className="font-mono text-[10px] text-slate-400">
              {activePane.indicators.length}
            </span>
          </button>

          <label
            className={`inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap md:min-h-0 ${
              activePane.showOiProfile
                ? isDark
                  ? 'border-[#f97316]/50 bg-[#f97316]/15 text-[#fdba74]'
                  : 'border-orange-200 bg-orange-50 text-[#c2410c]'
                : isDark
                ? 'border-slate-700 bg-[#1e2532] text-slate-300'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <input
              type="checkbox"
              checked={activePane.showOiProfile}
              onChange={(e) =>
                handleUpdatePane(activePane.id, (prev) => ({
                  ...prev,
                  showOiProfile: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 accent-[#f97316]"
            />
            <span>OI Profile</span>
          </label>

          <button
            type="button"
            onClick={() => setIsMarketBiasOpen((v) => !v)}
            aria-pressed={isMarketBiasOpen}
            aria-expanded={isMarketBiasOpen}
            title="Open One Glance Market Bias (Top 15 Heavyweight Contribution Line + 5m/10m/15m/1H OI & IV Histograms)"
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 md:min-h-0 ${
              isMarketBiasOpen
                ? 'border-[#f97316] bg-[#f97316] text-white shadow-2xs'
                : isDark
                ? 'border-slate-700 bg-[#1e2532] text-slate-100 hover:border-[#f97316] hover:text-[#fb923c]'
                : 'border-slate-300 bg-white text-slate-800 hover:border-[#f97316] hover:bg-orange-50 hover:text-[#ea580c]'
            }`}
          >
            <BarChart3
              className={`h-3.5 w-3.5 ${
                isMarketBiasOpen ? 'text-white' : 'text-[#f97316]'
              }`}
              aria-hidden="true"
            />
            <span>Market Bias</span>
          </button>

          {activeScannerLinkedIds.length > 0 && (
            <button
              type="button"
              onClick={handleToggleScannerIndicators}
              title={`Click to ${
                activeScannerIndicatorsVisible ? 'hide' : 'show'
              } scanner indicators: ${activeScannerSummary}`}
              aria-pressed={activeScannerIndicatorsVisible}
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-colors ${
                activeScannerIndicatorsVisible
                  ? isDark
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : isDark
                  ? 'border-slate-700 bg-[#1e2532] text-slate-400 hover:text-slate-200'
                  : 'border-slate-300 bg-slate-50 text-slate-500 hover:text-slate-800'
              }`}
            >
              {activeScannerIndicatorsVisible ? (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Scanner Indicators Applied</span>
              <span className="font-mono text-[10px] opacity-80">
                ({activeScannerLinkedIds.length})
              </span>
            </button>
          )}
        </div>

        {/* Right: 1/2/3/4 Split Layout Switcher, Theme Toggle, IST Clock */}
        <div className="flex shrink-0 flex-nowrap items-center gap-2 md:flex-wrap">
          <div
            role="group"
            aria-label="Multi-chart layout switcher"
            className={`flex items-center gap-0.5 rounded-md border p-0.5 ${
              isDark
                ? 'border-slate-700 bg-[#0d1117]'
                : 'border-slate-200 bg-slate-100'
            }`}
          >
            {LAYOUT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = layoutMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.label}
                  aria-label={opt.label}
                  aria-pressed={active}
                  onClick={() => setLayoutMode(opt.id)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-bold transition-colors ${
                    active
                      ? 'bg-[#f97316] text-white shadow-2xs'
                      : isDark
                      ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleTheme}
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label="Toggle Chart Theme"
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors ${
              isDark
                ? 'border-slate-700 bg-[#1e2532] text-amber-300 hover:border-slate-500'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Dark</span>
              </>
            )}
          </button>

          {rateLimitSec > 0 && (
            <span
              role="status"
              title="Backend returned HTTP 429; serving cached or fallback data while cooling down"
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium ${
                isDark
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              <span>Rate limited — showing cached/fallback data ({rateLimitSec}s)</span>
            </span>
          )}

          <span className="hidden font-mono text-[11px] text-slate-400 tabular-nums lg:inline">
            {istClock} IST
          </span>
        </div>
      </div>

      {/* Main Workspace: Left Vertical Drawing Rail + Multi-Pane Chart Grid + Optional Market Bias Sub-View */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div
          className={
            isMarketBiasOpen && isMarketBiasExpanded
              ? 'hidden'
              : `flex min-w-0 flex-1 ${
                  isMarketBiasOpen
                    ? 'min-h-[380px] sm:min-h-[440px] lg:min-h-0'
                    : 'min-h-[360px] lg:min-h-0'
                }`
          }
        >
          <DrawingToolbar
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            annotationsCount={activePane.annotations.length}
            magnetEnabled={magnetEnabled}
            onToggleMagnet={() => setMagnetEnabled((p) => !p)}
            lockAll={lockAllDrawings}
            onToggleLockAll={() => setLockAllDrawings((p) => !p)}
            hideDrawings={hideDrawings}
            onToggleHideDrawings={() => setHideDrawings((p) => !p)}
            onFitContent={() => {
              setFitNonce((n) => n + 1);
            }}
            onClearAll={() =>
              handleUpdatePane(activePane.id, (prev) => {
                const nextMap = { ...(prev.annotationsByKey ?? {}) };
                if (prev.activeAnnotationKey) {
                  nextMap[prev.activeAnnotationKey] = [];
                }
                return {
                  ...prev,
                  annotations: [],
                  annotationsByKey: nextMap,
                };
              })
            }
            theme={theme}
          />

          <div
            className={`grid min-h-0 min-w-0 flex-1 gap-1.5 p-1.5 ${gridClass} ${
              isDark ? 'bg-[#080b10]' : 'bg-slate-100'
            }`}
          >
            {visiblePanes.map((pane) => (
              <ChartPane
                key={pane.id}
                pane={pane}
                isActive={pane.id === activePane.id}
                isOnlyPane={layoutMode === '1'}
                theme={theme}
                activeTool={activeTool}
                magnetEnabled={magnetEnabled}
                lockAllDrawings={lockAllDrawings}
                hideDrawings={hideDrawings}
                pinnedTimeframes={pinnedTimeframes}
                onTogglePinTimeframe={handleTogglePinTimeframe}
                instruments={instruments}
                appSymbol={symbol}
                appSpot={spot}
                appPrevClose={prevClose}
                appFutPrice={futPrice}
                appChain={chain}
                appExpiries={expiries}
                appSelectedExpiryId={selectedExpiryId}
                feedMode={feedMode}
                feedConfig={feedConfig}
                liveStatus={liveStatus}
                onActivate={() => setActivePaneId(pane.id)}
                onUpdatePane={handleUpdatePane}
                onFinishTool={() => setActiveTool('CROSSHAIR')}
                onAddLeg={onAddLeg}
                fitNonce={fitNonce}
                selectedRange={selectedRange}
                rangeNonce={rangeNonce}
                onActiveBarsChange={handleActiveBarsChange}
                onExpandSingle={() => {
                  setActivePaneId(pane.id);
                  setLayoutMode('1');
                }}
              />
            ))}
          </div>
        </div>

        {isMarketBiasOpen && (
          <MarketBiasPanel
            theme={theme}
            indexSymbol={biasIndexSymbol}
            onChangeIndexSymbol={setBiasIndexSymbol}
            activePaneSymbol={activeBarsState.symbol || activePane.symbol}
            activeSpot={spot}
            activePrevClose={prevClose}
            chain={chain}
            pcr={activePcr}
            instruments={instruments}
            liveQuotesBySymbol={liveQuotesBySymbol}
            feedMode={feedMode}
            activeBars={activeBarsState.bars}
            liveBiasHistory={liveBiasHistory}
            liveChainHistory={liveChainHistory}
            isExpanded={isMarketBiasExpanded}
            onToggleExpand={() => setIsMarketBiasExpanded((v) => !v)}
            onClose={() => {
              setIsMarketBiasOpen(false);
              setIsMarketBiasExpanded(false);
            }}
          />
        )}
      </div>

      {/* Bottom Fullscreen Preference Bar */}
      {variant === 'floating' && windowControls && showFullscreenNotice && (
        <div
          className={`hidden shrink-0 items-center justify-between border-t px-3.5 py-1 text-[11px] md:flex ${
            isDark
              ? 'border-slate-800 bg-[#11151d] text-slate-400'
              : 'border-slate-200 bg-slate-50/80 text-slate-600'
          }`}
        >
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(windowControls.alwaysFullscreen)}
              onChange={(e) =>
                windowControls.onToggleAlwaysFullscreen?.(e.target.checked)
              }
              className="h-3.5 w-3.5 rounded border-slate-400 accent-[#f97316]"
            />
            <span>
              Always open in fullscreen (change anytime in{' '}
              <button
                type="button"
                onClick={(ev) => {
                  ev.preventDefault();
                  windowControls.onOpenSettings?.();
                }}
                className="font-medium text-[#f97316] hover:underline"
              >
                Profile &gt; Settings
              </button>
              )
            </span>
          </label>
          <button
            type="button"
            onClick={() => setShowFullscreenNotice(false)}
            aria-label="Dismiss fullscreen tip"
            className="rounded p-0.5 hover:bg-slate-500/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Indicators Modal for Active Pane */}
      <IndicatorsModal
        isOpen={isIndicatorsOpen}
        onClose={() => setIsIndicatorsOpen(false)}
        paneTitle={activePaneSummary}
        indicators={activePane.indicators}
        showOiProfile={activePane.showOiProfile}
        onToggleOiProfile={(next) =>
          handleUpdatePane(activePane.id, (prev) => ({
            ...prev,
            showOiProfile: next,
          }))
        }
        onAddIndicator={(ind) =>
          handleUpdatePane(activePane.id, (prev) => ({
            ...prev,
            indicators: [...prev.indicators, ind],
          }))
        }
        onUpdateIndicator={(id, patch) =>
          handleUpdatePane(activePane.id, (prev) => ({
            ...prev,
            indicators: prev.indicators.map((x) =>
              x.id === id ? { ...x, ...patch } : x
            ),
          }))
        }
        onRemoveIndicator={(id) =>
          handleUpdatePane(activePane.id, (prev) => ({
            ...prev,
            indicators: prev.indicators.filter((x) => x.id !== id),
          }))
        }
        theme={theme}
      />
    </section>
  );
};
