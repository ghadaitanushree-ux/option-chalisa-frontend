import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  ISeriesApi,
  LineSeries,
  LineStyle,
  TickMarkType,
  Time,
  createChart,
} from 'lightweight-charts';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Maximize2,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExpiryOption,
  FeedConfig,
  FeedMode,
  LiveConnectionStatus,
  OptionChainRow,
  OptionType,
  TradeSide,
} from '../types/options';
import { FnoInstrument } from '../data/fnoInstruments';
import { getATMStrike } from '../utils/strategyMath';
import { computeBackoffMs, normalizeRestBaseUrl } from '../utils/backendConfig';
import {
  CandleBar,
  CandleInstrumentMode,
  CandleTimeframe,
  ChartIndicatorConfig,
  ChartThemeMode,
  PaneSymbolMarketSnapshot,
  QUICK_TIMEFRAMES,
  TF_SECONDS,
  VALID_DATE_RE,
  buildFallbackSymbolSnapshot,
  chartTimeToKey,
  computeBollingerBands,
  computeEMAFromValues,
  computeRSIValues,
  computeSMAFromValues,
  computeVWAPValues,
  dateStrToIstSec,
  extractSourceValues,
  fetchBackendSymbolSnapshot,
  fetchCandlesWithCache,
  formatCandleTimestampIst,
  formatChartTimeForAxis,
  formatChartTimeForTooltip,
  formatIndicatorLabel,
  formatIstDateStr,
  formatIstLabel,
  getBarChartTime,
  getFreshCachedCandles,
  getIstMarketBucketSec,
  isDateScaleTimeframe,
  ChartRangePreset,
  MAX_IN_MEMORY_CANDLE_BARS,
  computeFromDateForRangePreset,
  computeLogicalRangeForPreset,
  mergeHistoricalCandles,
} from '../utils/chartEngine';
import {
  ChartAnnotation,
  ChartDrawingCanvasLayer,
  DrawingTool,
} from './ChartDrawingOverlay';
import { SmartTimeframeDropdown } from './SmartTimeframeDropdown';
import { IndicatorEditPopover } from './IndicatorsModal';
import { ChartPatternOverlay } from './ChartPatternOverlay';

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  instrumentMode: CandleInstrumentMode;
  strike: number;
  expiryId: string;
  timeframe: CandleTimeframe;
  refreshNonce?: number;
  indicators: ChartIndicatorConfig[];
  scannerLinkedIds?: string[];
  showOiProfile: boolean;
  annotations: ChartAnnotation[];
  annotationsByKey?: Record<string, ChartAnnotation[]>;
  activeAnnotationKey?: string;
}

const EMPTY_BARS: CandleBar[] = [];

interface CandleSeriesState {
  seriesKey: string;
  source: 'BACKEND' | 'CACHE' | 'FALLBACK' | 'EMPTY';
  feedOrigin?: 'UPSTOX_LIVE' | 'FREE_PREVIEW';
  bars: CandleBar[];
  hasMore?: boolean;
  oldestTime?: string | number | null;
  historyCappedBySource?: boolean;
}

interface ChartPaneProps {
  pane: ChartPaneConfig;
  isActive: boolean;
  isOnlyPane: boolean;
  theme: ChartThemeMode;
  activeTool: DrawingTool;
  magnetEnabled: boolean;
  lockAllDrawings: boolean;
  hideDrawings: boolean;
  pinnedTimeframes: CandleTimeframe[];
  onTogglePinTimeframe: (tf: CandleTimeframe) => void;
  instruments: FnoInstrument[];
  appSymbol: string;
  appSpot: number;
  appPrevClose: number;
  appFutPrice: number;
  appChain: OptionChainRow[];
  appExpiries: ExpiryOption[];
  appSelectedExpiryId: string;
  feedMode: FeedMode;
  feedConfig: FeedConfig;
  liveStatus: LiveConnectionStatus;
  onActivate: () => void;
  onUpdatePane: (
    paneId: string,
    updater: (prev: ChartPaneConfig) => ChartPaneConfig
  ) => void;
  onFinishTool: () => void;
  onAddLeg: (side: TradeSide, type: OptionType, strike: number, ltp: number) => void;
  onExpandSingle?: () => void;
  fitNonce?: number;
  selectedRange?: ChartRangePreset | null;
  rangeNonce?: number;
  onActiveBarsChange?: (symbol: string, bars: CandleBar[]) => void;
}

export const ChartPane: React.FC<ChartPaneProps> = ({
  pane,
  isActive,
  isOnlyPane,
  theme,
  activeTool,
  magnetEnabled,
  lockAllDrawings,
  hideDrawings,
  pinnedTimeframes,
  onTogglePinTimeframe,
  instruments,
  appSymbol,
  appSpot,
  appPrevClose,
  appFutPrice,
  appChain,
  appExpiries,
  appSelectedExpiryId,
  feedMode,
  feedConfig,
  liveStatus,
  onActivate,
  onUpdatePane,
  onFinishTool,
  onAddLeg,
  onExpandSingle,
  fitNonce = 0,
  selectedRange = null,
  rangeNonce = 0,
  onActiveBarsChange,
}) => {
  const isDark = theme === 'dark';

  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [editingIndicatorId, setEditingIndicatorId] = useState<string | null>(
    null
  );
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [isLegendExpanded, setIsLegendExpanded] = useState<boolean>(() =>
    Boolean(pane.scannerLinkedIds && pane.scannerLinkedIds.length > 0)
  );
  const [isLoadingBackend, setIsLoadingBackend] = useState(false);
  const [hoveredTimeKey, setHoveredTimeKey] = useState<string | null>(null);
  const [chartError, setChartError] = useState<string | null>(null);
  const [emptyCandlesNotice, setEmptyCandlesNotice] = useState<string | null>(
    null
  );
  const [rateLimitNotice, setRateLimitNotice] = useState<{
    message: string;
    retryAtMs: number;
    source: 'CACHE' | 'FALLBACK';
  } | null>(null);
  const [rateLimitCountdownSec, setRateLimitCountdownSec] = useState(0);
  const [fetchNonce, setFetchNonce] = useState(0);
  const [oiLayoutTick, setOiLayoutTick] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(400);
  const [priceScaleWidth, setPriceScaleWidth] = useState(68);
  const [showPatternOverlay, setShowPatternOverlay] = useState(false);
  const [showTrendChannel, setShowTrendChannel] = useState(false);
  const backoffAttemptRef = useRef(0);
  const forceRefreshRef = useRef(false);

  // Per-pane market snapshot when pane.symbol !== appSymbol
  const [externalSnapshot, setExternalSnapshot] =
    useState<PaneSymbolMarketSnapshot | null>(null);

  const symbolMenuRef = useRef<HTMLDivElement | null>(null);
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const lineSeriesMapRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map());

  const loadedSeriesKeyRef = useRef<string>('');
  const lastRenderedLenRef = useRef<number>(0);
  const timeframeRef = useRef<CandleTimeframe>(pane.timeframe);
  timeframeRef.current = pane.timeframe;
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const hasMoreRef = useRef<boolean>(false);
  const oldestTimeRef = useRef<string | number | null>(null);
  const loadingMoreRef = useRef<boolean>(false);
  const lastRequestedBeforeRef = useRef<string>('');
  const pendingScrollShiftRef = useRef<{
    addedCount: number;
    prevFrom: number;
    prevTo: number;
  } | null>(null);
  const loadOlderCandlesRef = useRef<(() => void) | null>(null);
  const scrollLoadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!symbolMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        symbolMenuRef.current &&
        !symbolMenuRef.current.contains(e.target as Node)
      ) {
        setSymbolMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [symbolMenuOpen]);

  // Clear selected drawing if pane loses focus
  useEffect(() => {
    if (!isActive) {
      setSelectedAnnId(null);
      setEditingIndicatorId(null);
    }
  }, [isActive]);

  useEffect(() => {
    if (pane.scannerLinkedIds && pane.scannerLinkedIds.length > 0) {
      setIsLegendExpanded(true);
    }
  }, [pane.scannerLinkedIds]);

  const usesAppMarket = pane.symbol.toUpperCase() === appSymbol.toUpperCase();

  // Compute option & contract metadata before deriving series / annotation scope keys
  const spot = usesAppMarket ? appSpot : externalSnapshot?.spot ?? appSpot;
  const prevClose = usesAppMarket
    ? appPrevClose
    : externalSnapshot?.prevClose ?? appPrevClose;
  const futPrice = usesAppMarket
    ? appFutPrice
    : externalSnapshot?.futPrice ?? appFutPrice;
  const chain = usesAppMarket ? appChain : externalSnapshot?.chain ?? appChain;
  const expiries = usesAppMarket
    ? appExpiries
    : externalSnapshot?.expiries ?? appExpiries;

  const activeExpiry = useMemo(() => {
    const targetId = pane.expiryId || (usesAppMarket ? appSelectedExpiryId : '');
    return (
      expiries.find((e) => e.id === targetId) ||
      expiries[0] || {
        id: '2026-12-01',
        label: 'Nearest',
        shortLabel: 'Nearest',
        daysToExpiry: 5,
      }
    );
  }, [expiries, pane.expiryId, usesAppMarket, appSelectedExpiryId]);

  const atm = useMemo(() => getATMStrike(spot, chain), [spot, chain]);

  const activeOptionRow = useMemo(
    () =>
      chain.find((r) => r.strike === pane.strike) ||
      chain.find((r) => r.strike === atm) ||
      chain[0],
    [chain, pane.strike, atm]
  );

  const resolvedStrike = activeOptionRow?.strike ?? (pane.strike || atm);
  const optionSide: OptionType = pane.instrumentMode === 'PE' ? 'PE' : 'CE';
  const isOptionMode =
    pane.instrumentMode === 'CE' || pane.instrumentMode === 'PE';

  const contractScopeId = isOptionMode
    ? `${resolvedStrike}-${activeExpiry.id}`
    : pane.instrumentMode === 'FUT'
    ? activeExpiry.id
    : 'SPOT';

  // Scope drawings per symbol + instrument + contract (shared across ALL timeframes)
  const annotationScopeKey = `${pane.symbol.toUpperCase()}|${pane.instrumentMode}|${contractScopeId}`;

  const scopedAnnotations = useMemo(() => {
    if (pane.annotationsByKey) {
      return pane.annotationsByKey[annotationScopeKey] ?? [];
    }
    if (
      pane.activeAnnotationKey &&
      pane.activeAnnotationKey !== annotationScopeKey
    ) {
      return [];
    }
    return pane.annotations;
  }, [
    pane.annotationsByKey,
    pane.activeAnnotationKey,
    pane.annotations,
    annotationScopeKey,
  ]);

  const updateScopedAnnotations = useCallback(
    (updater: (prevList: ChartAnnotation[]) => ChartAnnotation[]) => {
      onUpdatePane(pane.id, (prev) => {
        const currentList = prev.annotationsByKey
          ? prev.annotationsByKey[annotationScopeKey] ?? []
          : prev.activeAnnotationKey &&
            prev.activeAnnotationKey !== annotationScopeKey
          ? []
          : prev.annotations;
        const nextList = updater(currentList);
        return {
          ...prev,
          activeAnnotationKey: annotationScopeKey,
          annotations: nextList,
          annotationsByKey: {
            ...(prev.annotationsByKey ?? {}),
            [annotationScopeKey]: nextList,
          },
        };
      });
    },
    [annotationScopeKey, onUpdatePane, pane.id]
  );

  // Sync active annotations list and clear stale selection whenever symbol/mode/timeframe changes
  useEffect(() => {
    setSelectedAnnId(null);
    setHoveredTimeKey(null);
    onUpdatePane(pane.id, (prev) => {
      if (prev.activeAnnotationKey === annotationScopeKey && prev.annotationsByKey) {
        return prev;
      }
      const nextList = prev.annotationsByKey?.[annotationScopeKey] ?? [];
      return {
        ...prev,
        activeAnnotationKey: annotationScopeKey,
        annotations: nextList,
        annotationsByKey: {
          ...(prev.annotationsByKey ?? {}),
          [annotationScopeKey]: nextList,
        },
      };
    });
  }, [annotationScopeKey, pane.id, onUpdatePane]);

  // Delete selected annotation on Backspace / Delete when active
  useEffect(() => {
    if (!isActive || !selectedAnnId) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (lockAllDrawings) return;
        const targetAnn = scopedAnnotations.find((a) => a.id === selectedAnnId);
        if (targetAnn?.locked) return;
        e.preventDefault();
        updateScopedAnnotations((prevList) =>
          prevList.filter((a) => a.id !== selectedAnnId)
        );
        setSelectedAnnId(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [
    isActive,
    selectedAnnId,
    lockAllDrawings,
    scopedAnnotations,
    updateScopedAnnotations,
  ]);

  // Fetch symbol expiries/option-chain snapshot whenever an independent symbol is picked
  useEffect(() => {
    if (usesAppMarket) {
      setExternalSnapshot(null);
      return;
    }

    let cancelled = false;
    const fallbackSnap = buildFallbackSymbolSnapshot(pane.symbol, instruments);
    setExternalSnapshot(fallbackSnap);

    const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);

    void fetchBackendSymbolSnapshot(
      pane.symbol,
      cleanBase,
      feedConfig.apiToken,
      pane.expiryId,
      instruments
    ).then((snap) => {
      if (!cancelled && snap) {
        setExternalSnapshot(snap);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    usesAppMarket,
    pane.symbol,
    pane.expiryId,
    instruments,
    feedConfig.restUrl,
    feedConfig.apiToken,
  ]);

  // (Market snapshot fields computed above)

  const activeOptionContract = activeOptionRow
    ? optionSide === 'CE'
      ? activeOptionRow.call
      : activeOptionRow.put
    : null;

  const livePrice =
    pane.instrumentMode === 'SPOT'
      ? spot
      : pane.instrumentMode === 'FUT'
      ? futPrice
      : activeOptionContract?.ltp ?? spot;
  const livePriceRef = useRef(livePrice);
  livePriceRef.current = livePrice;

  const seriesKey = `${pane.id}|${pane.symbol}|${pane.instrumentMode}|${
    isOptionMode
      ? `${resolvedStrike}-${activeExpiry.id}`
      : pane.instrumentMode === 'FUT'
      ? activeExpiry.id
      : 'SPOT'
  }|${pane.timeframe}`;

  const [candleState, setCandleState] = useState<CandleSeriesState>(() => ({
    seriesKey,
    source: 'EMPTY',
    bars: [],
    hasMore: false,
    oldestTime: null,
    historyCappedBySource: false,
  }));
  const seriesKeyRef = useRef<string>(seriesKey);
  seriesKeyRef.current = seriesKey;
  const candleBarsRef = useRef<CandleBar[]>([]);
  candleBarsRef.current =
    candleState.seriesKey === seriesKey ? candleState.bars : EMPTY_BARS;

  const clearChartSeries = useCallback(() => {
    try {
      candleSeriesRef.current?.setData([]);
      volumeSeriesRef.current?.setData([]);
      lineSeriesMapRef.current.forEach((s) => s.setData([]));
    } catch {
      // ignore during chart teardown
    }
    loadedSeriesKeyRef.current = '';
    lastRenderedLenRef.current = 0;
  }, []);

  // Initialize TradingView lightweight-charts instance
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    let chart: IChartApi | null = null;
    try {
      const initialW = Math.max(container.clientWidth || 520, 220);
      const initialH = Math.max(container.clientHeight || 360, 180);
      setCanvasHeight(initialH);

      chart = createChart(container, {
        width: initialW,
        height: initialH,
        layout: {
          background: {
            type: ColorType.Solid,
            color: isDark ? '#0d1117' : '#FFFFFF',
          },
          textColor: isDark ? '#94A3B8' : '#475569',
          fontFamily: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, sans-serif',
          fontSize: 11,
        },
        grid: {
          vertLines: { color: isDark ? '#1c2331' : '#F1F5F9' },
          horzLines: { color: isDark ? '#1c2331' : '#F1F5F9' },
        },
        crosshair: {
          mode: CrosshairMode.Normal,
          vertLine: {
            color: isDark ? '#475569' : '#64748B',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: isDark ? '#f97316' : '#131722',
          },
          horzLine: {
            color: isDark ? '#475569' : '#64748B',
            width: 1,
            style: LineStyle.Dashed,
            labelBackgroundColor: isDark ? '#f97316' : '#131722',
          },
        },
        rightPriceScale: {
          borderColor: isDark ? '#1e293b' : '#E2E8F0',
          minimumWidth: 64,
          scaleMargins: { top: 0.1, bottom: 0.2 },
        },
        timeScale: {
          borderColor: isDark ? '#1e293b' : '#E2E8F0',
          timeVisible: !isDateScaleTimeframe(timeframeRef.current),
          secondsVisible: false,
          rightOffset: 6,
          barSpacing: 7,
          tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
            formatChartTimeForAxis(time, timeframeRef.current, tickMarkType),
        },
        localization: {
          locale: 'en-IN',
          timeFormatter: (t: Time) =>
            formatChartTimeForTooltip(t, timeframeRef.current),
        },
      });

      const candleSeries = chart.addSeries(CandlestickSeries, {
        upColor: '#089981',
        downColor: '#F23645',
        borderUpColor: '#089981',
        borderDownColor: '#F23645',
        wickUpColor: '#089981',
        wickDownColor: '#F23645',
        priceLineVisible: true,
        priceLineColor: '#f97316',
        lastValueVisible: true,
        priceFormat: {
          type: 'price',
          precision: 2,
          minMove: 0.05,
        },
      });

      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
        lastValueVisible: false,
        priceLineVisible: false,
      });
      chart.priceScale('volume').applyOptions({
        scaleMargins: { top: 0.78, bottom: 0 },
      });

      chart.subscribeCrosshairMove((param) => {
        if (!param.point || param.time === undefined) {
          setHoveredTimeKey(null);
          return;
        }
        const key = chartTimeToKey(param.time);
        setHoveredTimeKey(key || null);
      });

      chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        try {
          const w = chart?.priceScale('right').width();
          if (w && Number.isFinite(w) && w > 0) setPriceScaleWidth(w);
        } catch {
          // ignore
        }
        setOiLayoutTick((n) => (n + 1) % 1000000);
        if (
          range &&
          range.from < 20 &&
          hasMoreRef.current &&
          !loadingMoreRef.current
        ) {
          if (scrollLoadTimerRef.current !== null) {
            window.clearTimeout(scrollLoadTimerRef.current);
          }
          scrollLoadTimerRef.current = window.setTimeout(() => {
            scrollLoadTimerRef.current = null;
            if (hasMoreRef.current && !loadingMoreRef.current) {
              loadOlderCandlesRef.current?.();
            }
          }, 180);
        }
      });

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !chart) return;
        const nextW = Math.floor(entry.contentRect.width);
        const nextH = Math.floor(entry.contentRect.height);
        if (nextW > 0 && nextH > 0) {
          try {
            chart.applyOptions({ width: nextW, height: nextH });
            const psW = chart.priceScale('right').width();
            if (psW && Number.isFinite(psW) && psW > 0) {
              setPriceScaleWidth(psW);
            }
            setCanvasHeight(nextH);
            setOiLayoutTick((n) => (n + 1) % 1000000);
          } catch {
            // ignore transient resize error during teardown
          }
        }
      });
      resizeObserver.observe(container);

      chartRef.current = chart;
      candleSeriesRef.current = candleSeries;
      volumeSeriesRef.current = volumeSeries;
      const lineMap = lineSeriesMapRef.current;
      lineMap.clear();
      loadedSeriesKeyRef.current = '';
      lastRenderedLenRef.current = 0;
      setChartError(null);

      return () => {
        if (scrollLoadTimerRef.current !== null) {
          window.clearTimeout(scrollLoadTimerRef.current);
          scrollLoadTimerRef.current = null;
        }
        resizeObserver.disconnect();
        lineMap.clear();
        chart?.remove();
        chartRef.current = null;
        candleSeriesRef.current = null;
        volumeSeriesRef.current = null;
      };
    } catch (err) {
      setChartError(
        err instanceof Error ? err.message : 'Failed to initialize chart pane.'
      );
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update theme colors dynamically without tearing down the chart
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.applyOptions({
        layout: {
          background: {
            type: ColorType.Solid,
            color: isDark ? '#0d1117' : '#FFFFFF',
          },
          textColor: isDark ? '#94A3B8' : '#475569',
        },
        grid: {
          vertLines: { color: isDark ? '#1c2331' : '#F1F5F9' },
          horzLines: { color: isDark ? '#1c2331' : '#F1F5F9' },
        },
        crosshair: {
          vertLine: {
            color: isDark ? '#475569' : '#64748B',
            labelBackgroundColor: isDark ? '#f97316' : '#131722',
          },
          horzLine: {
            color: isDark ? '#475569' : '#64748B',
            labelBackgroundColor: isDark ? '#f97316' : '#131722',
          },
        },
        rightPriceScale: {
          borderColor: isDark ? '#1e293b' : '#E2E8F0',
        },
        timeScale: {
          borderColor: isDark ? '#1e293b' : '#E2E8F0',
        },
      });
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    if (!rateLimitNotice) {
      setRateLimitCountdownSec(0);
      return;
    }
    const updateSec = () => {
      const rem = Math.max(
        0,
        Math.ceil((rateLimitNotice.retryAtMs - Date.now()) / 1000)
      );
      setRateLimitCountdownSec(rem);
    };
    updateSec();
    const timer = window.setInterval(updateSec, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitNotice]);

  // Load candles via debounced, deduplicated cache + 429 stale/fallback loader
  useEffect(() => {
    let cancelled = false;
    let debounceTimer: number | null = null;
    let backoffRetryTimer: number | null = null;

    const shouldForceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;

    const expiryVal = activeExpiry.id || activeExpiry.shortLabel;
    const freshHit = !shouldForceRefresh
      ? getFreshCachedCandles({
          restUrl: feedConfig.restUrl,
          symbol: pane.symbol,
          timeframe: pane.timeframe,
          instrumentMode: pane.instrumentMode,
          expiry: expiryVal,
          strike: resolvedStrike,
        })
      : null;

    setHoveredTimeKey(null);
    setChartError(null);
    setEmptyCandlesNotice(null);

    if (freshHit && freshHit.bars.length > 0) {
      backoffAttemptRef.current = 0;
      setRateLimitNotice(null);
      setIsLoadingBackend(false);
      setCandleState({
        seriesKey,
        source: 'CACHE',
        feedOrigin: freshHit.feedOrigin,
        bars: freshHit.bars,
      });
      return () => {
        cancelled = true;
      };
    }

    clearChartSeries();
    setCandleState({
      seriesKey,
      source: 'EMPTY',
      bars: [],
    });
    setIsLoadingBackend(true);

    const runFetch = async () => {
      if (cancelled) return;
      const result = await fetchCandlesWithCache({
        restUrl: feedConfig.restUrl,
        apiToken: feedConfig.apiToken,
        symbol: pane.symbol,
        timeframe: pane.timeframe,
        instrumentMode: pane.instrumentMode,
        expiry: expiryVal,
        strike: resolvedStrike,
        fallbackPrice: livePriceRef.current,
        forceRefresh: shouldForceRefresh,
      });

      if (cancelled) return;
      setIsLoadingBackend(false);

      if (result.bars.length > 0) {
        setEmptyCandlesNotice(null);
        const oldestBarTime =
          result.oldestTime !== undefined && result.oldestTime !== null
            ? result.oldestTime
            : isDateScaleTimeframe(pane.timeframe)
            ? result.bars[0].timeKey
            : result.bars[0].timeSec;
        const nextHasMore =
          typeof result.hasMore === 'boolean' ? result.hasMore : false;
        hasMoreRef.current = nextHasMore;
        oldestTimeRef.current = oldestBarTime;
        lastRequestedBeforeRef.current = '';
        pendingScrollShiftRef.current = null;
        setCandleState({
          seriesKey,
          source: result.source,
          feedOrigin: result.feedOrigin,
          bars: result.bars,
          hasMore: nextHasMore,
          oldestTime: oldestBarTime,
          historyCappedBySource: Boolean(result.historyCappedBySource),
        });

        if (result.rateLimited) {
          setChartError(null);
          const delayMs = Math.max(
            result.retryAfterMs || 0,
            computeBackoffMs(backoffAttemptRef.current, 6000, 60000)
          );
          backoffAttemptRef.current = Math.min(backoffAttemptRef.current + 1, 5);
          setRateLimitNotice({
            message:
              result.notice || 'Rate limited — showing cached/fallback data',
            retryAtMs: Date.now() + delayMs,
            source: result.source === 'FALLBACK' ? 'FALLBACK' : 'CACHE',
          });
          backoffRetryTimer = window.setTimeout(() => {
            if (!cancelled) {
              setFetchNonce((n) => n + 1);
            }
          }, delayMs);
        } else {
          backoffAttemptRef.current = 0;
          setRateLimitNotice(null);
          setChartError(result.error ?? null);
        }
        return;
      }

      backoffAttemptRef.current = 0;
      setRateLimitNotice(null);
      loadedSeriesKeyRef.current = '';
      hasMoreRef.current = false;
      oldestTimeRef.current = null;
      lastRequestedBeforeRef.current = '';
      pendingScrollShiftRef.current = null;
      setCandleState({
        seriesKey,
        source: 'EMPTY',
        bars: [],
        hasMore: false,
        oldestTime: null,
        historyCappedBySource: false,
      });

      if (result.error) {
        setEmptyCandlesNotice(null);
        setChartError(result.error);
      } else {
        setChartError(null);
        setEmptyCandlesNotice(
          !isDateScaleTimeframe(pane.timeframe)
            ? `No intraday candles returned from backend for ${pane.symbol} (${pane.timeframe}) — try Retry or switch to 1D.`
            : `No candles returned from backend for ${pane.symbol} (${pane.timeframe}) — try Retry or another timeframe.`
        );
      }
    };

    // Debounce rapid symbol/timeframe/strike switches (300ms)
    debounceTimer = window.setTimeout(() => {
      void runFetch();
    }, 300);

    return () => {
      cancelled = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      if (backoffRetryTimer !== null) window.clearTimeout(backoffRetryTimer);
    };
  }, [
    seriesKey,
    fetchNonce,
    pane.refreshNonce,
    feedConfig.restUrl,
    feedConfig.apiToken,
    pane.symbol,
    pane.instrumentMode,
    pane.timeframe,
    resolvedStrike,
    isOptionMode,
    activeExpiry.id,
    activeExpiry.shortLabel,
    clearChartSeries,
  ]);

  // Apply live ticks to active bar only when live market streaming/polling is active
  useEffect(() => {
    if (
      feedMode !== 'LIVE' &&
      liveStatus !== 'CONNECTED' &&
      liveStatus !== 'REST_POLLING'
    ) {
      return;
    }
    if (!Number.isFinite(livePrice) || livePrice <= 0) return;

    setCandleState((prev) => {
      if (
        prev.seriesKey !== seriesKey ||
        (prev.source !== 'BACKEND' && prev.source !== 'CACHE') ||
        prev.bars.length === 0
      ) {
        return prev;
      }

      const last = prev.bars[prev.bars.length - 1];
      const nextPrice = Number(livePrice.toFixed(2));

      if (isDateScaleTimeframe(pane.timeframe)) {
        const todayStr = formatIstDateStr(Date.now());
        if (!VALID_DATE_RE.test(todayStr)) return prev;

        if (todayStr > last.timeKey && pane.timeframe === '1D') {
          const istSec = dateStrToIstSec(todayStr);
          const nextBar: CandleBar = {
            timeSec: istSec,
            timeKey: todayStr,
            timeLabel: formatIstLabel(istSec, pane.timeframe),
            open: last.close,
            high: Number(Math.max(last.close, nextPrice).toFixed(2)),
            low: Number(Math.min(last.close, nextPrice).toFixed(2)),
            close: nextPrice,
            volume: isOptionMode ? 65 : 650,
          };
          return {
            ...prev,
            bars: [...prev.bars.slice(-(MAX_IN_MEMORY_CANDLE_BARS - 1)), nextBar],
          };
        }

        if (Math.abs(last.close - nextPrice) < 0.005) return prev;
        const updated: CandleBar = {
          ...last,
          high: Number(Math.max(last.high, nextPrice).toFixed(2)),
          low: Number(Math.min(last.low, nextPrice).toFixed(2)),
          close: nextPrice,
          volume: last.volume + (isOptionMode ? 65 : 650),
        };
        return { ...prev, bars: [...prev.bars.slice(0, -1), updated] };
      }

      const currentBucketSec = getIstMarketBucketSec(
        Math.floor(Date.now() / 1000),
        pane.timeframe
      );

      if (currentBucketSec > last.timeSec) {
        const nextBar: CandleBar = {
          timeSec: currentBucketSec,
          timeKey: String(currentBucketSec),
          timeLabel: formatIstLabel(currentBucketSec, pane.timeframe),
          open: last.close,
          high: Number(Math.max(last.close, nextPrice).toFixed(2)),
          low: Number(Math.min(last.close, nextPrice).toFixed(2)),
          close: nextPrice,
          volume: isOptionMode ? 65 : 650,
        };
        return {
          ...prev,
          bars: [...prev.bars.slice(-(MAX_IN_MEMORY_CANDLE_BARS - 1)), nextBar],
        };
      }

      if (currentBucketSec < last.timeSec) return prev;
      if (Math.abs(last.close - nextPrice) < 0.005) return prev;

      const updated: CandleBar = {
        ...last,
        high: Number(Math.max(last.high, nextPrice).toFixed(2)),
        low: Number(Math.min(last.low, nextPrice).toFixed(2)),
        close: nextPrice,
        volume: last.volume + (isOptionMode ? 65 : 650),
      };
      return { ...prev, bars: [...prev.bars.slice(0, -1), updated] };
    });
  }, [feedMode, liveStatus, livePrice, pane.timeframe, isOptionMode, seriesKey]);

  const candles =
    candleState.seriesKey === seriesKey ? candleState.bars : EMPTY_BARS;
  const candleSource =
    candleState.seriesKey === seriesKey ? candleState.source : 'EMPTY';
  const historyCapped =
    candleState.seriesKey === seriesKey && Boolean(candleState.historyCappedBySource);

  const loadOlderCandles = useCallback(
    async (opts?: { fromDate?: string }) => {
      if (loadingMoreRef.current) return;
      const reqSeriesKey = seriesKeyRef.current;
      const existingBars = candleBarsRef.current;
      if (existingBars.length === 0) return;
      const expiryVal = isOptionMode
        ? activeExpiry.id
        : pane.instrumentMode === 'FUT'
        ? activeExpiry.id
        : undefined;
      const beforeCursor = opts?.fromDate
        ? undefined
        : oldestTimeRef.current !== null && oldestTimeRef.current !== undefined
        ? oldestTimeRef.current
        : isDateScaleTimeframe(pane.timeframe)
        ? existingBars[0].timeKey
        : existingBars[0].timeSec;
      const cursorKey = opts?.fromDate
        ? `from:${opts.fromDate}`
        : `before:${String(beforeCursor ?? '')}`;
      if (!opts?.fromDate && !beforeCursor) return;
      if (lastRequestedBeforeRef.current === cursorKey) return;
      lastRequestedBeforeRef.current = cursorKey;
      loadingMoreRef.current = true;
      setIsLoadingMore(true);

      const prevRange = chartRef.current?.timeScale().getVisibleLogicalRange() ?? null;
      try {
        const result = await fetchCandlesWithCache({
          restUrl: feedConfig.restUrl,
          apiToken: feedConfig.apiToken,
          symbol: pane.symbol,
          timeframe: pane.timeframe,
          instrumentMode: pane.instrumentMode,
          expiry: expiryVal,
          strike: resolvedStrike,
          fallbackPrice: livePriceRef.current,
          before: beforeCursor,
          fromDate: opts?.fromDate,
          limit: opts?.fromDate ? 5000 : 1000,
        });
        if (seriesKeyRef.current !== reqSeriesKey) return;
        const nextHasMore =
          typeof result.hasMore === 'boolean' ? result.hasMore : false;
        if (result.bars.length === 0) {
          hasMoreRef.current = false;
          setCandleState((prev) =>
            prev.seriesKey === reqSeriesKey
              ? {
                  ...prev,
                  hasMore: false,
                  historyCappedBySource:
                    prev.historyCappedBySource ||
                    Boolean(result.historyCappedBySource),
                }
              : prev
          );
          return;
        }

        const merged = mergeHistoricalCandles(
          result.bars,
          existingBars,
          pane.timeframe
        );
        const addedCount = Math.max(0, merged.length - existingBars.length);
        const nextOldest =
          result.oldestTime !== undefined && result.oldestTime !== null
            ? result.oldestTime
            : isDateScaleTimeframe(pane.timeframe)
            ? merged[0].timeKey
            : merged[0].timeSec;

        if (!opts?.fromDate && addedCount > 0 && prevRange) {
          pendingScrollShiftRef.current = {
            addedCount,
            prevFrom: prevRange.from,
            prevTo: prevRange.to,
          };
        }
        hasMoreRef.current = addedCount > 0 ? nextHasMore : false;
        oldestTimeRef.current = nextOldest;
        setCandleState((prev) => {
          if (prev.seriesKey !== reqSeriesKey) return prev;
          return {
            ...prev,
            bars: merged,
            hasMore: addedCount > 0 ? nextHasMore : false,
            oldestTime: nextOldest,
            historyCappedBySource:
              prev.historyCappedBySource || Boolean(result.historyCappedBySource),
          };
        });
      } finally {
        loadingMoreRef.current = false;
        if (seriesKeyRef.current === reqSeriesKey) {
          setIsLoadingMore(false);
        }
      }
    },
    [
      feedConfig.restUrl,
      feedConfig.apiToken,
      pane.symbol,
      pane.timeframe,
      pane.instrumentMode,
      activeExpiry.id,
      isOptionMode,
      resolvedStrike,
    ]
  );

  loadOlderCandlesRef.current = () => {
    void loadOlderCandles();
  };

  useEffect(() => {
    if (!isActive || !onActiveBarsChange) return;
    if (pane.instrumentMode === 'SPOT') {
      onActiveBarsChange(pane.symbol, candles);
    }
  }, [isActive, onActiveBarsChange, pane.symbol, pane.instrumentMode, candles]);

  // Compute all active indicator series values
  const indicatorValuesMap = useMemo(() => {
    const map = new Map<
      string,
      { primary: number[]; upper?: number[]; lower?: number[] }
    >();
    if (candles.length === 0) return map;

    for (const ind of pane.indicators) {
      if (ind.type === 'EMA') {
        const src = extractSourceValues(candles, ind.source);
        map.set(ind.id, { primary: computeEMAFromValues(src, ind.period) });
      } else if (ind.type === 'SMA') {
        const src = extractSourceValues(candles, ind.source);
        map.set(ind.id, { primary: computeSMAFromValues(src, ind.period) });
      } else if (ind.type === 'VWAP') {
        map.set(ind.id, { primary: computeVWAPValues(candles) });
      } else if (ind.type === 'BB') {
        const bb = computeBollingerBands(
          candles,
          ind.period,
          ind.stdDev ?? 2,
          ind.source
        );
        map.set(ind.id, {
          primary: bb.middle,
          upper: bb.upper,
          lower: bb.lower,
        });
      } else if (ind.type === 'RSI') {
        map.set(ind.id, {
          primary: computeRSIValues(candles, ind.period, ind.source),
        });
      }
    }
    return map;
  }, [candles, pane.indicators]);

  // Synchronize scale margins, time axis, and indicator series instances
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const volInd = pane.indicators.find((i) => i.type === 'VOLUME');
    const showVolume = Boolean(volInd && volInd.visible);
    const hasVisibleRsi = pane.indicators.some(
      (i) => i.type === 'RSI' && i.visible
    );

    try {
      chart.applyOptions({
        rightPriceScale: {
          scaleMargins: {
            top: 0.08,
            bottom: hasVisibleRsi ? 0.32 : showVolume ? 0.18 : 0.08,
          },
        },
        timeScale: {
          timeVisible: !isDateScaleTimeframe(pane.timeframe),
          secondsVisible: false,
          tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
            formatChartTimeForAxis(time, pane.timeframe, tickMarkType),
        },
        localization: {
          locale: 'en-IN',
          timeFormatter: (t: Time) => formatChartTimeForTooltip(t, pane.timeframe),
        },
      });

      volumeSeriesRef.current?.applyOptions({ visible: showVolume });
      chart.priceScale('volume').applyOptions({
        scaleMargins: hasVisibleRsi
          ? { top: 0.68, bottom: 0.22 }
          : { top: 0.82, bottom: 0 },
      });

      if (hasVisibleRsi) {
        chart.priceScale('rsi').applyOptions({
          scaleMargins: { top: 0.8, bottom: 0.02 },
          borderVisible: false,
        });
      }

      // Compute expected line series keys
      const expectedKeys = new Set<string>();
      for (const ind of pane.indicators) {
        if (ind.type === 'VOLUME') continue;
        if (ind.type === 'BB') {
          expectedKeys.add(`${ind.id}:mid`);
          expectedKeys.add(`${ind.id}:up`);
          expectedKeys.add(`${ind.id}:low`);
        } else {
          expectedKeys.add(`${ind.id}:main`);
        }
      }

      // Remove deleted series
      for (const [k, s] of lineSeriesMapRef.current.entries()) {
        if (!expectedKeys.has(k)) {
          try {
            chart.removeSeries(s);
          } catch {
            // ignore
          }
          lineSeriesMapRef.current.delete(k);
        }
      }

      // Create or update line series options
      for (const ind of pane.indicators) {
        if (ind.type === 'VOLUME') continue;
        if (ind.type === 'BB') {
          const specs: [string, LineStyle, number, string][] = [
            [`${ind.id}:mid`, LineStyle.Solid, ind.lineWidth, ind.color],
            [`${ind.id}:up`, LineStyle.Dashed, 1, ind.color],
            [`${ind.id}:low`, LineStyle.Dashed, 1, ind.color],
          ];
          for (const [key, style, lw, col] of specs) {
            let s = lineSeriesMapRef.current.get(key);
            if (!s) {
              s = chart.addSeries(LineSeries, {
                color: col,
                lineWidth: lw as 1 | 2 | 3 | 4,
                lineStyle: style,
                priceLineVisible: false,
                lastValueVisible: false,
                crosshairMarkerVisible: false,
                visible: ind.visible,
              });
              lineSeriesMapRef.current.set(key, s);
            } else {
              s.applyOptions({
                color: col,
                lineWidth: lw as 1 | 2 | 3 | 4,
                lineStyle: style,
                visible: ind.visible,
              });
            }
          }
        } else {
          const key = `${ind.id}:main`;
          let s = lineSeriesMapRef.current.get(key);
          const isRsi = ind.type === 'RSI';
          const isVwap = ind.type === 'VWAP';
          if (!s) {
            s = chart.addSeries(LineSeries, {
              color: ind.color,
              lineWidth: ind.lineWidth,
              lineStyle: isVwap ? LineStyle.Dashed : LineStyle.Solid,
              priceScaleId: isRsi ? 'rsi' : 'right',
              priceLineVisible: false,
              lastValueVisible: isRsi,
              crosshairMarkerVisible: true,
              visible: ind.visible,
            });
            lineSeriesMapRef.current.set(key, s);
          } else {
            s.applyOptions({
              color: ind.color,
              lineWidth: ind.lineWidth,
              lineStyle: isVwap ? LineStyle.Dashed : LineStyle.Solid,
              visible: ind.visible,
            });
          }
        }
      }
    } catch (err) {
      setChartError(
        err instanceof Error ? err.message : 'Failed to update chart indicators.'
      );
    }
  }, [pane.timeframe, pane.indicators]);

  // Push candlestick + volume + dynamic indicator series data
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries) return;

    if (candleState.seriesKey !== seriesKey || candles.length === 0) {
      clearChartSeries();
      return;
    }

    const pushFullDataset = () => {
      const candleData = [];
      const volumeData = [];

      for (let idx = 0; idx < candles.length; idx++) {
        const c = candles[idx];
        if (![c.open, c.high, c.low, c.close, c.volume].every(Number.isFinite)) {
          continue;
        }
        const t = getBarChartTime(c, pane.timeframe);
        candleData.push({
          time: t,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        });
        volumeData.push({
          time: t,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgba(8, 153, 129, 0.28)'
              : 'rgba(242, 54, 69, 0.28)',
        });
      }

      if (candleData.length === 0) return;

      candleSeries.setData(candleData);
      volumeSeries.setData(volumeData);

      // Push every active indicator series
      for (const ind of pane.indicators) {
        if (ind.type === 'VOLUME') continue;
        const vals = indicatorValuesMap.get(ind.id);
        if (!vals) continue;

        if (ind.type === 'BB') {
          const midS = lineSeriesMapRef.current.get(`${ind.id}:mid`);
          const upS = lineSeriesMapRef.current.get(`${ind.id}:up`);
          const lowS = lineSeriesMapRef.current.get(`${ind.id}:low`);
          const midD = [];
          const upD = [];
          const lowD = [];
          for (let idx = 0; idx < candles.length; idx++) {
            const t = getBarChartTime(candles[idx], pane.timeframe);
            const m = vals.primary[idx];
            const u = vals.upper?.[idx];
            const l = vals.lower?.[idx];
            if (Number.isFinite(m)) midD.push({ time: t, value: m });
            if (u !== undefined && Number.isFinite(u)) upD.push({ time: t, value: u });
            if (l !== undefined && Number.isFinite(l)) lowD.push({ time: t, value: l });
          }
          midS?.setData(midD);
          upS?.setData(upD);
          lowS?.setData(lowD);
        } else {
          const s = lineSeriesMapRef.current.get(`${ind.id}:main`);
          if (!s) continue;
          const d = [];
          for (let idx = 0; idx < candles.length; idx++) {
            const v = vals.primary[idx];
            if (Number.isFinite(v)) {
              d.push({ time: getBarChartTime(candles[idx], pane.timeframe), value: v });
            }
          }
          s.setData(d);
        }
      }

      if (loadedSeriesKeyRef.current !== seriesKey) {
        chart.priceScale('right').applyOptions({ autoScale: true });
        chart.timeScale().fitContent();
      } else if (pendingScrollShiftRef.current) {
        const { addedCount, prevFrom, prevTo } = pendingScrollShiftRef.current;
        pendingScrollShiftRef.current = null;
        try {
          chart.timeScale().setVisibleLogicalRange({
            from: prevFrom + addedCount,
            to: prevTo + addedCount,
          });
        } catch {
          // ignore transient range restoration error
        }
      }

      loadedSeriesKeyRef.current = seriesKey;
      lastRenderedLenRef.current = candles.length;
      try {
        const psW = chart.priceScale('right').width();
        if (psW && Number.isFinite(psW) && psW > 0) {
          setPriceScaleWidth(psW);
        }
      } catch {
        // ignore
      }
      setOiLayoutTick((n) => (n + 1) % 1000000);
      window.requestAnimationFrame(() => {
        setOiLayoutTick((n) => (n + 1) % 1000000);
      });
    };

    try {
      const isFullReload =
        loadedSeriesKeyRef.current !== seriesKey ||
        lastRenderedLenRef.current === 0 ||
        candles.length < lastRenderedLenRef.current ||
        pendingScrollShiftRef.current !== null ||
        candles.length - lastRenderedLenRef.current > 2;

      if (isFullReload) {
        pushFullDataset();
        setChartError(null);
        return;
      }

      const lastIdx = candles.length - 1;
      const last = candles[lastIdx];
      const t = getBarChartTime(last, pane.timeframe);
      candleSeries.update({
        time: t,
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });
      volumeSeries.update({
        time: t,
        value: last.volume,
        color:
          last.close >= last.open
            ? 'rgba(8, 153, 129, 0.32)'
            : 'rgba(242, 54, 69, 0.32)',
      });
      for (const ind of pane.indicators) {
        if (ind.type === 'VOLUME') continue;
        const vals = indicatorValuesMap.get(ind.id);
        if (!vals) continue;
        if (ind.type === 'BB') {
          const midS = lineSeriesMapRef.current.get(`${ind.id}:mid`);
          const upS = lineSeriesMapRef.current.get(`${ind.id}:up`);
          const lowS = lineSeriesMapRef.current.get(`${ind.id}:low`);
          const m = vals.primary[lastIdx];
          const u = vals.upper?.[lastIdx];
          const l = vals.lower?.[lastIdx];
          if (Number.isFinite(m)) midS?.update({ time: t, value: m });
          if (u !== undefined && Number.isFinite(u)) upS?.update({ time: t, value: u });
          if (l !== undefined && Number.isFinite(l)) lowS?.update({ time: t, value: l });
        } else {
          const v = vals.primary[lastIdx];
          if (Number.isFinite(v)) {
            lineSeriesMapRef.current.get(`${ind.id}:main`)?.update({ time: t, value: v });
          }
        }
      }
      lastRenderedLenRef.current = candles.length;
      setChartError(null);
    } catch {
      try {
        pushFullDataset();
        setChartError(null);
      } catch (err) {
        setChartError(
          err instanceof Error ? err.message : 'Chart rendering error.'
        );
      }
    }
  }, [
    candles,
    indicatorValuesMap,
    pane.indicators,
    pane.timeframe,
    seriesKey,
    candleState.seriesKey,
    clearChartSeries,
  ]);

  const handleFitContent = useCallback(() => {
    try {
      chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
      chartRef.current?.timeScale().fitContent();
      setOiLayoutTick((n) => (n + 1) % 1000000);
    } catch {
      // ignore
    }
  }, []);

  const lastFitNonceRef = useRef(fitNonce);
  useEffect(() => {
    if (fitNonce === lastFitNonceRef.current) return;
    lastFitNonceRef.current = fitNonce;
    if (isActive) {
      handleFitContent();
    }
  }, [fitNonce, isActive, handleFitContent]);

  const lastRangeNonceRef = useRef(rangeNonce);
  useEffect(() => {
    if (rangeNonce === lastRangeNonceRef.current) return;
    lastRangeNonceRef.current = rangeNonce;
    if (!isActive || !selectedRange) return;
    const bars = candleBarsRef.current;
    if (bars.length > 0) {
      const targetRange = computeLogicalRangeForPreset(bars, selectedRange);
      if (targetRange) {
        try {
          chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
          chartRef.current?.timeScale().setVisibleLogicalRange(targetRange);
          setOiLayoutTick((n) => (n + 1) % 1000000);
        } catch {
          // ignore
        }
      }
      if (hasMoreRef.current && !loadingMoreRef.current) {
        const fromDate = computeFromDateForRangePreset(selectedRange);
        if (fromDate) {
          const oldestKey = bars[0].timeKey;
          if (!isDateScaleTimeframe(pane.timeframe) || oldestKey > fromDate) {
            void loadOlderCandles({ fromDate });
          }
        } else if (selectedRange === 'ALL') {
          void loadOlderCandles();
        }
      }
    }
  }, [rangeNonce, selectedRange, isActive, pane.timeframe, loadOlderCandles]);

  // Compute Call/Put OI Profile bars aligned to right price scale
  const oiProfileData = useMemo(() => {
    if (!pane.showOiProfile || chain.length === 0) {
      return {
        maxOi: 1,
        priceAligned: [] as {
          strike: number;
          y: number;
          callOi: number;
          putOi: number;
        }[],
      };
    }

    const maxOi = Math.max(
      ...chain.flatMap((r) => [r.call.oi, r.put.oi]),
      1
    );
    const priceAligned: {
      strike: number;
      y: number;
      callOi: number;
      putOi: number;
    }[] = [];
    const series = candleSeriesRef.current;

    if (series && !isOptionMode) {
      const topBound = 16;
      const bottomBound = Math.max(canvasHeight - 36, 100);
      for (const row of chain) {
        try {
          const y = series.priceToCoordinate(row.strike);
          if (
            y !== null &&
            Number.isFinite(y) &&
            y >= topBound &&
            y <= bottomBound
          ) {
            priceAligned.push({
              strike: row.strike,
              y: Number(y),
              callOi: row.call.oi,
              putOi: row.put.oi,
            });
          }
        } catch {
          // ignore unready scale
        }
      }
    }

    return { maxOi, priceAligned };
  }, [pane.showOiProfile, chain, isOptionMode, canvasHeight, oiLayoutTick]);

  const activeIdx = useMemo(() => {
    if (candles.length === 0) return -1;
    if (hoveredTimeKey !== null) {
      const idx = candles.findIndex((c) => c.timeKey === hoveredTimeKey);
      if (idx >= 0) return idx;
    }
    return candles.length - 1;
  }, [candles, hoveredTimeKey]);

  const activeCandle = activeIdx >= 0 ? candles[activeIdx] : undefined;
  const prevCandle = activeIdx > 0 ? candles[activeIdx - 1] : activeCandle;
  const legendChg = activeCandle
    ? activeCandle.close - (prevCandle?.close ?? activeCandle.open)
    : 0;
  const legendChgPct =
    activeCandle && (prevCandle?.close ?? activeCandle.open) > 0
      ? (legendChg / (prevCandle?.close ?? activeCandle.open)) * 100
      : 0;
  const isLegendUp = legendChg >= 0;

  const filteredSymbols = useMemo(() => {
    const q = symbolQuery.trim().toUpperCase();
    if (!q) return instruments.slice(0, 40);
    return instruments
      .filter(
        (i) =>
          i.symbol.toUpperCase().includes(q) ||
          i.name.toUpperCase().includes(q)
      )
      .slice(0, 40);
  }, [instruments, symbolQuery]);

  const handleSelectPaneTimeframe = (tf: CandleTimeframe) => {
    onActivate();
    setHoveredTimeKey(null);
    setChartError(null);
    setEmptyCandlesNotice(null);
    if (pane.timeframe === tf) {
      forceRefreshRef.current = true;
      setFetchNonce((n) => n + 1);
    } else {
      onUpdatePane(pane.id, (prev) => ({
        ...prev,
        timeframe: tf,
      }));
    }
  };

  return (
    <div
      onMouseDown={onActivate}
      className={`relative flex h-full min-h-0 flex-col overflow-hidden rounded border transition-colors ${
        isActive
          ? isDark
            ? 'border-[#f97316] ring-1 ring-[#f97316]/40 bg-[#0d1117]'
            : 'border-[#f97316] ring-1 ring-[#f97316]/35 bg-white'
          : isDark
          ? 'border-slate-800 bg-[#0d1117] hover:border-slate-700'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      {/* Per-Pane Compact Header Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-1 border-b px-2 py-1 text-[11px] ${
          isDark
            ? 'border-slate-800 bg-[#131822] text-slate-200'
            : 'border-slate-200 bg-slate-50/90 text-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* Active Pane Indicator Dot */}
          <span
            title={isActive ? 'Active chart window' : 'Click to activate window'}
            className={`h-2 w-2 rounded-full ${
              isActive
                ? 'bg-[#f97316]'
                : isDark
                ? 'bg-slate-600'
                : 'bg-slate-300'
            }`}
          />

          {/* Symbol Search Selector */}
          <div ref={symbolMenuRef} className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivate();
                setSymbolMenuOpen((p) => !p);
              }}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold transition-colors ${
                isDark
                  ? 'hover:bg-[#1e2532] text-white'
                  : 'hover:bg-slate-200/70 text-slate-900'
              }`}
            >
              <Search className="h-3 w-3 opacity-70" />
              <span>{pane.symbol}</span>
              <ChevronDown className="h-2.5 w-2.5 opacity-60" />
            </button>

            {symbolMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute left-0 top-full z-50 mt-1 w-60 rounded-lg border p-2 shadow-2xl ${
                  isDark
                    ? 'border-slate-700 bg-[#151a24] text-slate-100'
                    : 'border-slate-200 bg-white text-slate-900'
                }`}
              >
                <div
                  className={`mb-1.5 flex items-center gap-1.5 rounded border px-2 py-1 ${
                    isDark
                      ? 'border-slate-700 bg-[#0d1117]'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <Search className="h-3 w-3 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    value={symbolQuery}
                    onChange={(e) => setSymbolQuery(e.target.value)}
                    placeholder="Search NIFTY, BANKNIFTY, F&O..."
                    className="w-full bg-transparent text-xs focus:outline-none"
                  />
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-500/15">
                  {filteredSymbols.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => {
                        clearChartSeries();
                        onUpdatePane(pane.id, (prev) => ({
                          ...prev,
                          symbol: item.symbol,
                          strike: 0,
                          expiryId: '',
                        }));
                        setSymbolMenuOpen(false);
                        setSymbolQuery('');
                      }}
                      className={`flex w-full items-center justify-between px-2 py-1.5 text-left text-xs ${
                        item.symbol === pane.symbol
                          ? 'bg-[#f97316]/15 font-bold text-[#f97316]'
                          : isDark
                          ? 'hover:bg-[#1e2532]'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <span>{item.symbol}</span>
                      <span className="text-[10px] text-slate-400">
                        {item.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Instrument Mode Switcher: SPOT | FUT | CE | PE */}
          <div
            role="group"
            aria-label="Instrument mode"
            className={`flex items-center rounded p-0.5 ${
              isDark ? 'bg-[#0d1117]' : 'bg-slate-200/70'
            }`}
          >
            {(['SPOT', 'FUT', 'CE', 'PE'] as const).map((mode) => {
              const active = pane.instrumentMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    clearChartSeries();
                    onUpdatePane(pane.id, (prev) => ({
                      ...prev,
                      instrumentMode: mode,
                      strike: prev.strike || atm,
                      expiryId: prev.expiryId || activeExpiry.id,
                    }));
                    setFetchNonce((n) => n + 1);
                  }}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                    active
                      ? mode === 'CE'
                        ? 'bg-emerald-600 text-white'
                        : mode === 'PE'
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#f97316] text-white'
                      : isDark
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>

          {/* Expiry & Strike Pickers (auto-enabled for CE / PE / FUT) */}
          {isOptionMode && (
            <select
              aria-label="Option strike"
              value={resolvedStrike}
              onChange={(e) => {
                clearChartSeries();
                const nextStrike = Number(e.target.value);
                onUpdatePane(pane.id, (prev) => ({ ...prev, strike: nextStrike }));
                setFetchNonce((n) => n + 1);
              }}
              className={`rounded border px-1 py-0.5 font-mono text-[10px] font-bold focus:outline-none ${
                isDark
                  ? 'border-slate-700 bg-[#1e2532] text-slate-100'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
              {chain.map((r) => (
                <option key={r.strike} value={r.strike}>
                  {r.strike}
                </option>
              ))}
            </select>
          )}

          {pane.instrumentMode !== 'SPOT' && (
            <select
              aria-label="Contract expiry"
              value={activeExpiry.id}
              onChange={(e) => {
                clearChartSeries();
                const nextExp = e.target.value;
                onUpdatePane(pane.id, (prev) => ({ ...prev, expiryId: nextExp }));
                setFetchNonce((n) => n + 1);
              }}
              className={`rounded border px-1 py-0.5 font-mono text-[10px] focus:outline-none ${
                isDark
                  ? 'border-slate-700 bg-[#1e2532] text-slate-100'
                  : 'border-slate-300 bg-white text-slate-800'
              }`}
            >
              {expiries.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.shortLabel}
                </option>
              ))}
            </select>
          )}

          {isOptionMode && activeOptionRow && activeOptionContract && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                title={`Buy ${activeOptionRow.strike} ${optionSide}`}
                onClick={() =>
                  onAddLeg(
                    'BUY',
                    optionSide,
                    activeOptionRow.strike,
                    activeOptionContract.ltp
                  )
                }
                className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-blue-700"
              >
                B
              </button>
              <button
                type="button"
                title={`Sell ${activeOptionRow.strike} ${optionSide}`}
                onClick={() =>
                  onAddLeg(
                    'SELL',
                    optionSide,
                    activeOptionRow.strike,
                    activeOptionContract.ltp
                  )
                }
                className="rounded bg-[#f97316] px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-[#ea580c]"
              >
                S
              </button>
            </div>
          )}
        </div>

        {/* Right Controls: Quick Timeframes + Smart Timeframe + Auto Scale + Expand */}
        <div className="flex flex-wrap items-center gap-1">
          <div
            role="group"
            aria-label="Chart bar timeframes"
            className={`flex items-center gap-0.5 rounded p-0.5 ${
              isDark ? 'bg-[#0d1117]' : 'bg-slate-200/70'
            }`}
          >
            {QUICK_TIMEFRAMES.map((tf) => {
              const active = pane.timeframe === tf;
              return (
                <button
                  key={`pane-tf-${tf}`}
                  type="button"
                  aria-pressed={active}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectPaneTimeframe(tf);
                  }}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                    active
                      ? 'bg-[#f97316] text-white'
                      : isDark
                      ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>
          <SmartTimeframeDropdown
            value={pane.timeframe}
            pinned={pinnedTimeframes}
            onChange={handleSelectPaneTimeframe}
            onTogglePin={onTogglePinTimeframe}
            theme={theme}
            compact
            align="right"
          />

          <button
            type="button"
            onClick={() => setShowPatternOverlay((v) => !v)}
            aria-pressed={showPatternOverlay}
            title="Toggle W / M Pattern & H / L Swing Overlay"
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
              showPatternOverlay
                ? 'border-[#089981]/60 bg-[#089981]/15 text-[#089981]'
                : isDark
                ? 'border-slate-700 bg-[#1e2532] text-slate-400 hover:border-slate-500 hover:text-white'
                : 'border-slate-300 bg-white text-slate-500 hover:border-slate-400 hover:text-slate-900'
            }`}
          >
            W/M
          </button>

          <button
            type="button"
            onClick={() => setShowTrendChannel((v) => !v)}
            aria-pressed={showTrendChannel}
            title="Toggle Auto Trendlines & Price Channel"
            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
              showTrendChannel
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-400'
                : isDark
                ? 'border-slate-700 bg-[#1e2532] text-slate-400 hover:border-slate-500 hover:text-white'
                : 'border-slate-300 bg-white text-slate-500 hover:border-slate-400 hover:text-slate-900'
            }`}
          >
            Trend
          </button>

          <button
            type="button"
            onClick={handleFitContent}
            title="Auto Scale & Fit Chart"
            className={`rounded border px-1.5 py-0.5 font-semibold transition-colors ${
              isDark
                ? 'border-slate-700 bg-[#1e2532] text-slate-300 hover:border-[#f97316] hover:text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-[#f97316] hover:text-[#ea580c]'
            }`}
          >
            Auto
          </button>

          {!isOnlyPane && onExpandSingle && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExpandSingle();
              }}
              title="Maximize this chart pane"
              aria-label="Maximize this chart pane"
              className={`rounded p-1 transition-colors ${
                isDark
                  ? 'text-slate-400 hover:bg-[#1e2532] hover:text-white'
                  : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking Rate-Limit / Empty / Error Status Banners when candles already exist */}
      {rateLimitNotice && candles.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1 text-[11px] ${
            isDark
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
            <span className="font-medium">{rateLimitNotice.message}</span>
            {rateLimitCountdownSec > 0 && (
              <span className="font-mono text-[10px] opacity-80">
                (retrying in {rateLimitCountdownSec}s)
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                forceRefreshRef.current = true;
                setFetchNonce((n) => n + 1);
              }}
              className={`rounded border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                isDark
                  ? 'border-amber-400/40 bg-[#151a24] text-amber-200 hover:bg-amber-500/20'
                  : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
              }`}
            >
              Retry Now
            </button>
            <button
              type="button"
              onClick={() => setRateLimitNotice(null)}
              aria-label="Dismiss rate limit notice"
              className="rounded p-0.5 hover:bg-black/10"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {chartError && candles.length > 0 && !rateLimitNotice && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-b border-amber-300/40 bg-amber-500/10 px-3 py-1 text-[11px] text-amber-600"
        >
          <span className="font-mono">{chartError}</span>
          <button
            type="button"
            onClick={() => {
              forceRefreshRef.current = true;
              setFetchNonce((n) => n + 1);
            }}
            className="rounded border border-current/30 px-2 py-0.5 text-[10px] font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {emptyCandlesNotice && candles.length > 0 && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1 text-[11px] ${
            isDark
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span className="font-medium">{emptyCandlesNotice}</span>
          <div className="flex items-center gap-1.5">
            {pane.timeframe !== '1D' && (
              <button
                type="button"
                onClick={() => handleSelectPaneTimeframe('1D')}
                className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                  isDark
                    ? 'border-amber-400/40 bg-[#151a24] text-amber-200 hover:bg-amber-500/20'
                    : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                }`}
              >
                Switch to 1D
              </button>
            )}
            <button
              type="button"
              onClick={() => setEmptyCandlesNotice(null)}
              aria-label="Dismiss message"
              className="rounded p-0.5 hover:bg-black/10"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {/* Chart Canvas Area */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={chartContainerRef}
          className="h-full w-full"
          aria-label={`${pane.symbol} ${pane.instrumentMode} ${pane.timeframe} chart`}
        />

        {isLoadingBackend && (
          <div
            className={`pointer-events-none absolute z-20 flex items-center justify-center ${
              candles.length === 0 ? 'inset-0' : 'right-20 top-2'
            }`}
          >
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm ${
                isDark
                  ? 'border-slate-700 bg-[#151a24]/95 text-slate-200'
                  : 'border-slate-200 bg-white/95 text-slate-700'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#f97316]" />
              <span>
                Loading {pane.timeframe} candles for {pane.symbol}...
              </span>
            </div>
          </div>
        )}

        {!isLoadingBackend &&
          candles.length === 0 &&
          (chartError || emptyCandlesNotice) && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
              <div
                role={chartError ? 'alert' : 'status'}
                className={`flex max-w-md flex-col items-center gap-2.5 rounded-lg border px-4 py-3 text-center shadow-sm ${
                  isDark
                    ? 'border-slate-700 bg-[#151a24]/95 text-slate-200'
                    : 'border-slate-200 bg-white/95 text-slate-700'
                }`}
              >
                <span
                  className={`text-xs font-semibold ${
                    chartError
                      ? isDark
                        ? 'text-rose-400'
                        : 'text-rose-600'
                      : isDark
                      ? 'text-amber-300'
                      : 'text-amber-700'
                  }`}
                >
                  {chartError
                    ? 'Unable to Load Real Candles'
                    : 'No Candles Returned'}
                </span>
                <p className="text-[11px] leading-relaxed opacity-90">
                  {chartError || emptyCandlesNotice}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      forceRefreshRef.current = true;
                      setFetchNonce((n) => n + 1);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-[#f97316] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#ea580c]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                  {pane.timeframe !== '1D' && (
                    <button
                      type="button"
                      onClick={() => handleSelectPaneTimeframe('1D')}
                      className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isDark
                          ? 'border-slate-600 bg-[#1e2532] text-slate-200 hover:border-[#f97316]'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-[#f97316]'
                      }`}
                    >
                      Switch to 1D
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* Top-Left OHLCV + Interactive Indicator Legend */}
        <div className="pointer-events-none absolute left-2.5 top-1.5 z-20 max-w-[85%] select-none">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-snug">
            <span
              className={`font-bold tracking-tight ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              {isOptionMode
                ? `${pane.symbol} ${resolvedStrike} ${optionSide}`
                : pane.instrumentMode === 'FUT'
                ? `${pane.symbol} FUT`
                : pane.symbol}{' '}
              · {pane.timeframe} · NSE
            </span>
            <span
              title={
                isLoadingBackend
                  ? 'Fetching Candles from Backend...'
                  : candleSource === 'FALLBACK'
                  ? 'Rate limited — showing fallback candles'
                  : candleSource === 'CACHE' && rateLimitNotice
                  ? 'Rate limited — showing cached candles'
                  : (candleSource === 'BACKEND' || candleSource === 'CACHE') &&
                    candles.length > 0
                  ? candleState.feedOrigin === 'FREE_PREVIEW'
                    ? 'Free Preview Feed (Delayed Public NSE Candles)'
                    : candleSource === 'CACHE'
                    ? 'Cached Upstox Live Candles'
                    : 'Upstox Live Candle Feed'
                  : chartError
                  ? 'Backend Candle Fetch Failed'
                  : 'No Candles Loaded'
              }
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                isLoadingBackend
                  ? 'animate-pulse bg-[#f97316]'
                  : candleSource === 'FALLBACK' || Boolean(rateLimitNotice)
                  ? 'bg-amber-400'
                  : (candleSource === 'BACKEND' || candleSource === 'CACHE') &&
                    candles.length > 0
                  ? candleState.feedOrigin === 'FREE_PREVIEW'
                    ? 'bg-amber-500'
                    : 'bg-[#089981]'
                  : chartError
                  ? 'bg-rose-500'
                  : 'bg-slate-400'
              }`}
            />
            {candles.length > 0 && rateLimitNotice ? (
              <span
                className={`rounded px-1.5 py-0.2 text-[9px] font-semibold ${
                  isDark
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {candleSource === 'FALLBACK' ? 'Fallback (429)' : 'Cached (429)'}
              </span>
            ) : (
              (candleSource === 'BACKEND' || candleSource === 'CACHE') &&
              candles.length > 0 &&
              candleState.feedOrigin === 'FREE_PREVIEW' && (
                <span
                  className={`rounded px-1 py-0.2 text-[9px] font-semibold ${
                    isDark
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Free Preview
                </span>
              )
            )}

            {activeCandle && (
              <span className="font-mono text-[10.5px] tabular-nums">
                <span className="text-slate-400">O</span>
                <span className={isLegendUp ? 'text-[#089981]' : 'text-[#F23645]'}>
                  {activeCandle.open.toFixed(2)}
                </span>{' '}
                <span className="text-slate-400">H</span>
                <span className={isLegendUp ? 'text-[#089981]' : 'text-[#F23645]'}>
                  {activeCandle.high.toFixed(2)}
                </span>{' '}
                <span className="text-slate-400">L</span>
                <span className={isLegendUp ? 'text-[#089981]' : 'text-[#F23645]'}>
                  {activeCandle.low.toFixed(2)}
                </span>{' '}
                <span className="text-slate-400">C</span>
                <span className={isLegendUp ? 'text-[#089981]' : 'text-[#F23645]'}>
                  {activeCandle.close.toFixed(2)}
                </span>{' '}
                <span className={isLegendUp ? 'text-[#089981]' : 'text-[#F23645]'}>
                  {legendChg >= 0 ? '+' : ''}
                  {legendChg.toFixed(2)} ({legendChg >= 0 ? '+' : ''}
                  {legendChgPct.toFixed(2)}%)
                </span>{' '}
                <span
                  className={
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }
                >
                  · {formatCandleTimestampIst(activeCandle, pane.timeframe)}
                </span>
              </span>
            )}
          </div>

          {isLegendExpanded && (
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
              {pane.indicators.map((ind) => {
                const vals = indicatorValuesMap.get(ind.id);
                const latestVal =
                  activeIdx >= 0 && vals
                    ? vals.primary[activeIdx]
                    : undefined;
                const isEditing = editingIndicatorId === ind.id;

                return (
                  <div
                    key={ind.id}
                    className={`pointer-events-auto relative inline-flex items-center gap-1 rounded border px-1.5 py-0.5 transition-colors group ${
                      isDark
                        ? 'border-slate-800 bg-[#151a24]/85 text-slate-200 hover:border-slate-600'
                        : 'border-slate-200/90 bg-white/85 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: ind.color }}
                      className="h-1.5 w-1.5 rounded-full"
                    />
                    <span
                      className={`font-semibold ${
                        ind.visible ? '' : 'line-through opacity-50'
                      }`}
                    >
                      {formatIndicatorLabel(ind)}
                    </span>
                    {ind.visible &&
                      ind.type === 'VOLUME' &&
                      activeCandle && (
                        <span className="font-mono text-[#089981]">
                          {activeCandle.volume.toLocaleString('en-IN')}
                        </span>
                      )}
                    {ind.visible &&
                      ind.type !== 'VOLUME' &&
                      latestVal !== undefined && (
                        <span
                          style={{ color: ind.color }}
                          className="font-mono tabular-nums"
                        >
                          {latestVal.toFixed(2)}
                        </span>
                      )}

                    {/* Quick Action Icons: Eye / Gear / Trash */}
                    <span className="ml-0.5 inline-flex items-center gap-0.5 opacity-75 group-hover:opacity-100">
                      <button
                        type="button"
                        title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                        aria-label={ind.visible ? 'Hide indicator' : 'Show indicator'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdatePane(pane.id, (prev) => ({
                            ...prev,
                            indicators: prev.indicators.map((x) =>
                              x.id === ind.id ? { ...x, visible: !x.visible } : x
                            ),
                          }));
                        }}
                        className="rounded p-0.5 hover:bg-slate-500/20"
                      >
                        {ind.visible ? (
                          <Eye className="h-2.5 w-2.5" />
                        ) : (
                          <EyeOff className="h-2.5 w-2.5" />
                        )}
                      </button>

                      {ind.type !== 'VOLUME' && (
                        <button
                          type="button"
                          title="Edit indicator settings"
                          aria-label="Edit indicator settings"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingIndicatorId(isEditing ? null : ind.id);
                          }}
                          className={`rounded p-0.5 hover:bg-slate-500/20 ${
                            isEditing ? 'text-[#f97316]' : ''
                          }`}
                        >
                          <Settings className="h-2.5 w-2.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        title="Remove indicator"
                        aria-label="Remove indicator"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (editingIndicatorId === ind.id) {
                            setEditingIndicatorId(null);
                          }
                          onUpdatePane(pane.id, (prev) => ({
                            ...prev,
                            indicators: prev.indicators.filter(
                              (x) => x.id !== ind.id
                            ),
                          }));
                        }}
                        className="rounded p-0.5 text-rose-500 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </span>

                    {isEditing && (
                      <div className="absolute left-0 top-full z-50 mt-1">
                        <IndicatorEditPopover
                          indicator={ind}
                          theme={theme}
                          onUpdate={(patch) =>
                            onUpdatePane(pane.id, (prev) => ({
                              ...prev,
                              indicators: prev.indicators.map((x) =>
                                x.id === ind.id ? { ...x, ...patch } : x
                              ),
                            }))
                          }
                          onClose={() => setEditingIndicatorId(null)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              {pane.indicators.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsLegendExpanded(false)}
                  title="Collapse indicator legend"
                  className={`pointer-events-auto rounded border p-0.5 ${
                    isDark
                      ? 'border-slate-800 bg-[#151a24]/80 text-slate-400'
                      : 'border-slate-200 bg-white/80 text-slate-500'
                  }`}
                >
                  <ChevronUp className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          )}

          {!isLegendExpanded && pane.indicators.length > 0 && (
            <button
              type="button"
              onClick={() => setIsLegendExpanded(true)}
              title="Expand indicator legend"
              className={`pointer-events-auto mt-0.5 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
                isDark
                  ? 'border-slate-800 bg-[#151a24]/80 text-slate-300'
                  : 'border-slate-200 bg-white/85 text-slate-600'
              }`}
            >
              <span>Indicators ({pane.indicators.length})</span>
              <ChevronDown className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        {/* Price-Aligned OI Profile Bars */}
        {pane.showOiProfile &&
          !isOptionMode &&
          oiProfileData.priceAligned.length > 0 && (
            <div
              aria-hidden="true"
              style={{ right: `${priceScaleWidth}px`, bottom: '28px' }}
              className="pointer-events-none absolute left-0 top-0 z-[5] overflow-hidden"
            >
              {oiProfileData.priceAligned.map((item) => {
                const callPct = Math.max(
                  (item.callOi / oiProfileData.maxOi) * 100,
                  3
                );
                const putPct = Math.max(
                  (item.putOi / oiProfileData.maxOi) * 100,
                  3
                );
                return (
                  <div
                    key={item.strike}
                    style={{ top: `${Math.round(item.y - 3)}px` }}
                    className="absolute right-0 flex w-36 flex-col items-end gap-[1px]"
                  >
                    <div
                      style={{ width: `${callPct}%` }}
                      className="h-[3px] rounded-l-[1px] bg-[#F23645]/45"
                    />
                    <div
                      style={{ width: `${putPct}%` }}
                      className="h-[3px] rounded-l-[1px] bg-[#089981]/45"
                    />
                  </div>
                );
              })}
            </div>
          )}

        {/* Automatic W / M Pattern, H/L Swing Markers & Candle-Snapped Trendlines / Channel */}
        <ChartPatternOverlay
          chartRef={chartRef}
          seriesRef={candleSeriesRef}
          seriesKey={seriesKey}
          timeframe={pane.timeframe}
          bars={candles}
          layoutTick={oiLayoutTick}
          priceScaleWidth={priceScaleWidth}
          visible={showPatternOverlay && candles.length >= 6}
          showTrendChannel={showTrendChannel && candles.length >= 6}
          theme={theme}
        />

        {/* Interactive Drawing Layer + Floating Drawing Edit Bar */}
        <ChartDrawingCanvasLayer
          chartRef={chartRef}
          seriesRef={candleSeriesRef}
          seriesKey={seriesKey}
          timeframe={pane.timeframe}
          bars={candles}
          layoutTick={oiLayoutTick}
          activeTool={isActive ? activeTool : 'CROSSHAIR'}
          annotations={scopedAnnotations}
          selectedId={isActive ? selectedAnnId : null}
          onSelectAnnotation={(id) => {
            onActivate();
            setSelectedAnnId(id);
          }}
          onAddAnnotation={(ann) =>
            updateScopedAnnotations((prevList) => [...prevList, ann])
          }
          onUpdateAnnotation={(id, patch) =>
            updateScopedAnnotations((prevList) =>
              prevList.map((a) =>
                a.id === id ? ({ ...a, ...patch } as ChartAnnotation) : a
              )
            )
          }
          onCloneAnnotation={(id) => {
            const src = scopedAnnotations.find((a) => a.id === id);
            if (!src) return;
            const cloneId = `ann-${Date.now()}`;
            const timeShiftSec = 3 * TF_SECONDS[pane.timeframe];
            const cloneAnchor = (
              pt: { logical?: number; price: number; timeSec?: number; timeMs?: number; timeKey?: string },
              priceMult = 1
            ) => {
              const baseSec =
                pt.timeMs !== undefined
                  ? pt.timeMs / 1000
                  : pt.timeSec;
              const nextSec =
                baseSec !== undefined ? Number((baseSec + timeShiftSec).toFixed(3)) : undefined;
              return {
                price:
                  priceMult === 1
                    ? pt.price
                    : Number((pt.price * priceMult).toFixed(2)),
                timeSec: nextSec,
                timeMs: nextSec !== undefined ? Math.round(nextSec * 1000) : undefined,
                logical: pt.logical !== undefined ? pt.logical + 3 : undefined,
              };
            };
            let cloned: ChartAnnotation;
            if (src.kind === 'HORIZONTAL') {
              cloned = { ...src, id: cloneId, price: Number((src.price * 1.002).toFixed(2)) };
            } else if (
              src.kind === 'TEXT' ||
              src.kind === 'HORIZONTAL_RAY' ||
              src.kind === 'VERTICAL' ||
              src.kind === 'CROSS_LINE'
            ) {
              cloned = {
                ...src,
                id: cloneId,
                anchor: cloneAnchor(
                  src.anchor,
                  src.kind === 'VERTICAL' ? 1 : 1.001
                ),
              };
            } else if (src.kind === 'BRUSH') {
              cloned = {
                ...src,
                id: cloneId,
                points: src.points.map((pt) => cloneAnchor(pt)),
              };
            } else {
              cloned = {
                ...src,
                id: cloneId,
                p1: cloneAnchor(src.p1),
                p2: cloneAnchor(src.p2),
              };
            }
            updateScopedAnnotations((prevList) => [...prevList, cloned]);
            setSelectedAnnId(cloneId);
          }}
          onDeleteAnnotation={(id) => {
            updateScopedAnnotations((prevList) =>
              prevList.filter((a) => a.id !== id)
            );
            if (selectedAnnId === id) setSelectedAnnId(null);
          }}
          onFinishTool={onFinishTool}
          magnetEnabled={magnetEnabled}
          lockAll={lockAllDrawings}
          hideDrawings={hideDrawings}
          theme={theme}
        />

        {(isLoadingMore || historyCapped) && (
          <div className="pointer-events-none absolute bottom-8 left-2 z-[6] flex items-center gap-1.5">
            {isLoadingMore && (
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium backdrop-blur-xs ${
                  isDark
                    ? 'border-slate-700/80 bg-[#0d1117]/85 text-slate-300'
                    : 'border-slate-300 bg-white/90 text-slate-700'
                }`}
              >
                Loading history…
              </span>
            )}
            {!isLoadingMore && historyCapped && (
              <span
                title="Upstream data source limits how far back intraday candles go for this symbol/timeframe."
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium backdrop-blur-xs ${
                  isDark
                    ? 'border-amber-500/30 bg-[#1a1610]/85 text-amber-300'
                    : 'border-amber-300 bg-amber-50/90 text-amber-800'
                }`}
              >
                Source cap
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
