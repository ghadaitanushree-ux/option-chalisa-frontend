import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CandlestickChart,
  Check,
  Code2,
  Copy,
  FolderOpen,
  Hash,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { FnoInstrument } from '../data/fnoInstruments';
import { FeedConfig, FeedMode } from '../types/options';
import {
  BUILTIN_SCANNER_PRESETS,
  BackendOperator,
  BackendScannerMeta,
  BackendScannerPreset,
  OperandKind,
  SCANNER_METRICS,
  SavedScannerPreset,
  ScannerChartOpenContext,
  ScannerCondition,
  ScannerMatchMode,
  ScannerMatchRow,
  ScannerOperand,
  ScannerSegment,
  ScannerTimeframe,
  buildScannerRunPayload,
  defaultPeriodForMetric,
  extractChartContextFromConditions,
  fetchBackendScannerMeta,
  fetchBackendScannerPresets,
  loadSavedScanners,
  makeOperand,
  makeScannerCondition,
  normalizeCondition,
  persistSavedScanners,
  runLiveScanner,
} from '../utils/scannerEngine';
import { IndexAlignedScannerPanel } from './IndexAlignedScannerPanel';

interface CustomScannerViewProps {
  instruments: FnoInstrument[];
  feedMode: FeedMode;
  feedConfig: FeedConfig;
  isMarketOpen?: boolean;
  onOpenSymbolChart: (
    symbol: string,
    scannerContext?: ScannerChartOpenContext
  ) => void;
  onOpenSymbolOptionChain?: (symbol: string) => void;
}

const CHARTINK_TIMEFRAMES: Array<{ value: ScannerTimeframe; label: string }> = [
  { value: '1D', label: 'Daily' },
  { value: '1W', label: 'Weekly' },
  { value: '1M', label: 'Monthly' },
  { value: '15m', label: '15m' },
  { value: '5m', label: '5m' },
  { value: '1m', label: '1m' },
  { value: '30m', label: '30m' },
  { value: '1H', label: '1H' },
  { value: '3m', label: '3m' },
];

const CHARTINK_PRIMARY_METRICS = [
  'close',
  'open',
  'high',
  'low',
  'volume',
  'range',
  'hh',
  'll',
  'sma',
  'ema',
  'rsi',
  'vwap',
];

const CHARTINK_EXTRA_METRICS = SCANNER_METRICS.filter(
  (m) => !CHARTINK_PRIMARY_METRICS.includes(m.value)
);

const CHARTINK_METRIC_LABELS: Record<string, string> = {
  close: 'Close',
  open: 'Open',
  high: 'High',
  low: 'Low',
  volume: 'Volume',
  range: 'Range (H - L)',
  hh: 'Highest High (HH)',
  ll: 'Lowest Low (LL)',
  sma: 'SMA',
  ema: 'EMA',
  rsi: 'RSI',
  vwap: 'VWAP',
};

const CHARTINK_OPERATORS: Array<{ value: BackendOperator; label: string }> = [
  { value: 'gt', label: 'Greater than' },
  { value: 'lt', label: 'Less than' },
  { value: 'gte', label: '>=' },
  { value: 'lte', label: '<=' },
  { value: 'eq', label: 'Equals' },
  { value: 'neq', label: '!=' },
  { value: 'crosses_above', label: 'Crosses Above' },
  { value: 'crosses_below', label: 'Crosses Below' },
];

const OFFSET_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function formatOffsetLabel(offset: number): string {
  if (offset === 0) return 'Latest';
  if (offset === 1) return '1 bar ago';
  return `${offset} bars ago`;
}

// Show inline (Period) box strictly for explicit period-parameterized indicators
// (HH, LL, SMA, EMA, RSI, etc.), keeping Close, Open, High, Low, Volume, Range, VWAP clean.
const PERIOD_INPUT_METRICS = new Set([
  'hh',
  'll',
  'sma',
  'ema',
  'rsi',
  'atr',
  'bb_upper',
  'bb_lower',
  'max_high',
  'min_low',
  'avg_volume',
  'volume_ratio',
]);

function showsInlinePeriod(
  metric: string,
  extraMetaMetrics: BackendScannerMeta['metrics'] = []
): boolean {
  if (PERIOD_INPUT_METRICS.has(metric)) return true;
  const metaMatch = extraMetaMetrics.find((m) => m.value === metric);
  return Boolean(metaMatch?.usesPeriod);
}

interface InlineOperandPillsProps {
  side: 'left' | 'right';
  operand: ScannerOperand;
  extraMetaMetrics?: BackendScannerMeta['metrics'];
  allowModeSwitch?: boolean;
  onChange: (next: ScannerOperand) => void;
}

const InlineOperandPills: React.FC<InlineOperandPillsProps> = ({
  side,
  operand,
  extraMetaMetrics = [],
  allowModeSwitch = true,
  onChange,
}) => {
  const hasMath = operand.multiplier !== 1 || operand.add !== 0;
  const [showMath, setShowMath] = useState<boolean>(hasMath);

  useEffect(() => {
    if (hasMath) setShowMath(true);
  }, [hasMath]);

  const handleModeToggle = () => {
    const nextKind: OperandKind =
      operand.kind === 'indicator' ? 'number' : 'indicator';
    onChange({
      ...operand,
      kind: nextKind,
      value: nextKind === 'number' ? operand.value || 0 : operand.value,
      metric: operand.metric || 'close',
      period:
        operand.period > 0
          ? operand.period
          : defaultPeriodForMetric(operand.metric || 'close'),
    });
  };

  const handleMetricChange = (metric: string) => {
    const needsPeriod = showsInlinePeriod(metric, extraMetaMetrics);
    const metaMatch = extraMetaMetrics.find((m) => m.value === metric);
    const defaultP = metaMatch?.defaultPeriod ?? defaultPeriodForMetric(metric);
    onChange({
      ...operand,
      metric,
      period: needsPeriod
        ? showsInlinePeriod(operand.metric, extraMetaMetrics) && operand.period > 0
          ? operand.period
          : defaultP
        : 1,
    });
  };

  const tfExists = CHARTINK_TIMEFRAMES.some((t) => t.value === operand.timeframe);
  const metricExists =
    SCANNER_METRICS.some((m) => m.value === operand.metric) ||
    extraMetaMetrics.some((m) => m.value === operand.metric);
  const offsetExists = OFFSET_OPTIONS.includes(operand.offset);

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {allowModeSwitch && (
        <button
          type="button"
          onClick={handleModeToggle}
          title={
            operand.kind === 'indicator'
              ? 'Switch to numeric constant'
              : 'Switch to indicator'
          }
          className={`inline-flex h-6 items-center gap-0.5 rounded border px-1.5 text-[11px] font-semibold transition-colors ${
            operand.kind === 'number'
              ? 'border-purple-200 bg-purple-50 text-purple-700'
              : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-800'
          }`}
        >
          {operand.kind === 'number' ? (
            <Hash className="h-3 w-3" aria-hidden="true" />
          ) : (
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          )}
        </button>
      )}

      {operand.kind === 'number' ? (
        <span className="inline-flex items-center gap-1 rounded border border-purple-200 bg-purple-50/70 px-1.5 py-0.5 text-xs">
          <span className="font-medium text-purple-700">Number</span>
          <input
            type="number"
            step="any"
            aria-label={`${side} numeric value`}
            value={operand.value}
            onChange={(e) => {
              const n = parseFloat(e.target.value);
              onChange({ ...operand, value: Number.isFinite(n) ? n : 0 });
            }}
            className="w-20 rounded border border-purple-200 bg-white px-1.5 py-0.5 text-right font-mono text-xs font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
          />
        </span>
      ) : (
        <>
          {/* Offset Pill */}
          <select
            aria-label={`${side} bar offset`}
            value={operand.offset}
            onChange={(e) =>
              onChange({ ...operand, offset: Number(e.target.value) || 0 })
            }
            className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-orange-500 focus:outline-none"
          >
            {OFFSET_OPTIONS.map((off) => (
              <option key={off} value={off}>
                {formatOffsetLabel(off)}
              </option>
            ))}
            {!offsetExists && (
              <option value={operand.offset}>
                {formatOffsetLabel(operand.offset)}
              </option>
            )}
          </select>

          {/* Timeframe Pill */}
          <select
            aria-label={`${side} timeframe`}
            value={operand.timeframe}
            onChange={(e) =>
              onChange({
                ...operand,
                timeframe: e.target.value as ScannerTimeframe,
              })
            }
            className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-orange-500 focus:outline-none"
          >
            {CHARTINK_TIMEFRAMES.map((tf) => (
              <option key={tf.value} value={tf.value}>
                {tf.label}
              </option>
            ))}
            {!tfExists && (
              <option value={operand.timeframe}>{operand.timeframe}</option>
            )}
          </select>

          {/* Metric Pill */}
          <select
            aria-label={`${side} metric`}
            value={operand.metric}
            onChange={(e) => handleMetricChange(e.target.value)}
            className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold text-slate-900 hover:border-slate-300 focus:border-orange-500 focus:outline-none"
          >
            {CHARTINK_PRIMARY_METRICS.map((m) => (
              <option key={m} value={m}>
                {CHARTINK_METRIC_LABELS[m]}
              </option>
            ))}
            {CHARTINK_EXTRA_METRICS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
            {extraMetaMetrics.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
            {!metricExists && (
              <option value={operand.metric}>{operand.metric}</option>
            )}
          </select>

          {/* Inline (Period) box strictly for HH / LL / SMA / EMA / RSI / period indicators */}
          {showsInlinePeriod(operand.metric, extraMetaMetrics) && (
            <span className="inline-flex h-6 items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1 text-xs text-slate-500">
              <span>(</span>
              <input
                type="number"
                min={1}
                max={500}
                aria-label={`${side} period`}
                value={operand.period}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  onChange({
                    ...operand,
                    period: Number.isFinite(n) && n >= 1 ? n : 1,
                  });
                }}
                className="w-10 bg-transparent text-center font-mono text-xs font-bold text-slate-900 focus:outline-none"
              />
              <span>)</span>
            </span>
          )}

          {/* Optional * Multiplier & + Offset Pills */}
          {showMath ? (
            <span className="inline-flex h-6 items-center gap-1 rounded border border-amber-200 bg-amber-50/80 px-1.5 text-xs text-amber-800">
              <span className="font-mono font-bold">*</span>
              <input
                type="number"
                step="any"
                aria-label={`${side} multiplier`}
                title="Multiplier (e.g. 0.90 for 10% below)"
                value={operand.multiplier}
                onChange={(e) => {
                  const n = parseFloat(e.target.value);
                  onChange({
                    ...operand,
                    multiplier: Number.isFinite(n) ? n : 1,
                  });
                }}
                className="w-12 bg-transparent text-right font-mono text-xs font-semibold text-slate-900 focus:outline-none"
              />
              <span className="border-l border-amber-200 pl-1 font-mono font-bold">
                +
              </span>
              <input
                type="number"
                step="any"
                aria-label={`${side} add offset`}
                title="Add / subtract constant offset"
                value={operand.add}
                onChange={(e) => {
                  const n = parseFloat(e.target.value);
                  onChange({
                    ...operand,
                    add: Number.isFinite(n) ? n : 0,
                  });
                }}
                className="w-11 bg-transparent text-right font-mono text-xs font-semibold text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                title="Reset multiplier & offset"
                onClick={() => {
                  onChange({ ...operand, multiplier: 1.0, add: 0.0 });
                  setShowMath(false);
                }}
                className="ml-0.5 text-amber-600 hover:text-rose-600"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setShowMath(true)}
              title="Add multiplier (*) or offset (+)"
              className="inline-flex h-6 items-center rounded border border-dashed border-slate-300 px-1.5 font-mono text-[11px] font-semibold text-slate-400 hover:border-amber-400 hover:text-amber-700"
            >
              */+
            </button>
          )}
        </>
      )}
    </span>
  );
};

export const CustomScannerView: React.FC<CustomScannerViewProps> = ({
  instruments,
  feedMode,
  feedConfig,
  isMarketOpen,
  onOpenSymbolChart,
  onOpenSymbolOptionChain,
}) => {
  const [scannerTab, setScannerTab] = useState<'INDEX_ALIGNED' | 'CUSTOM_RULES'>(
    'INDEX_ALIGNED'
  );
  const [presets, setPresets] = useState<BackendScannerPreset[]>(
    BUILTIN_SCANNER_PRESETS
  );
  const [presetSource, setPresetSource] = useState<'BACKEND' | 'BUILTIN'>(
    'BUILTIN'
  );
  const [isLoadingPresets, setIsLoadingPresets] = useState<boolean>(false);

  const [activePresetId, setActivePresetId] = useState<string>(
    BUILTIN_SCANNER_PRESETS[0].id
  );
  const [segment, setSegment] = useState<ScannerSegment>(
    BUILTIN_SCANNER_PRESETS[0].segment
  );
  const [matchMode, setMatchMode] = useState<ScannerMatchMode>(
    BUILTIN_SCANNER_PRESETS[0].match_mode
  );
  const [limit, setLimit] = useState<number>(
    BUILTIN_SCANNER_PRESETS[0].limit ?? 50
  );
  const [conditions, setConditions] = useState<ScannerCondition[]>(() =>
    BUILTIN_SCANNER_PRESETS[0].conditions.map((c, idx) =>
      normalizeCondition(c, idx, 'init')
    )
  );

  const [extraMetaMetrics, setExtraMetaMetrics] = useState<
    BackendScannerMeta['metrics']
  >([]);
  const [savedScanners, setSavedScanners] = useState<SavedScannerPreset[]>(() =>
    loadSavedScanners()
  );
  const [activeSavedScanId, setActiveSavedScanId] = useState<string>('');
  const [editingPresetName, setEditingPresetName] = useState<string | null>(
    BUILTIN_SCANNER_PRESETS[0].name
  );
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState<boolean>(false);
  const [isMyScansOpen, setIsMyScansOpen] = useState<boolean>(false);
  const [renamingScanId, setRenamingScanId] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState<string>('');
  const [isSavingOpen, setIsSavingOpen] = useState<boolean>(false);
  const [isSaveAsNewOpen, setIsSaveAsNewOpen] = useState<boolean>(false);
  const [scannerNameInput, setScannerNameInput] = useState<string>('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [hasRunScan, setHasRunScan] = useState<boolean>(false);
  const [matches, setMatches] = useState<ScannerMatchRow[]>([]);
  const [scanSource, setScanSource] = useState<'BACKEND' | 'LOCAL'>('BACKEND');
  const [backendSource, setBackendSource] = useState<string | undefined>(
    undefined
  );
  const [timeframesUsed, setTimeframesUsed] = useState<string[] | undefined>(
    undefined
  );
  const [matchedCount, setMatchedCount] = useState<number | undefined>(
    undefined
  );
  const [scannedCount, setScannedCount] = useState<number>(0);
  const [universeSize, setUniverseSize] = useState<number | undefined>(
    undefined
  );
  const [isPartialScan, setIsPartialScan] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number | undefined>(undefined);
  const [runErrorNote, setRunErrorNote] = useState<string | null>(null);
  const [scanElapsedMs, setScanElapsedMs] = useState<number>(0);
  const [activeScanMeta, setActiveScanMeta] = useState<{
    tfs: string[];
    count: number;
  }>({ tfs: [], count: 0 });

  const [showJsonPayload, setShowJsonPayload] = useState<boolean>(false);
  const [resultFilter, setResultFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<'symbol' | 'ltp' | 'chgPct' | 'volume'>(
    'chgPct'
  );
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const scanRequestIdRef = useRef<number>(0);

  useEffect(() => {
    if (!isScanning) {
      setScanElapsedMs(0);
      return undefined;
    }
    const start = Date.now();
    setScanElapsedMs(0);
    const id = window.setInterval(() => {
      setScanElapsedMs(Date.now() - start);
    }, 250);
    return () => window.clearInterval(id);
  }, [isScanning]);

  const executeScan = useCallback(
    async (params: {
      seg: ScannerSegment;
      mode: ScannerMatchMode;
      lim: number;
      conds: ScannerCondition[];
    }) => {
      const reqId = ++scanRequestIdRef.current;
      const enabledConds = params.conds.filter((c) => c.enabled);
      if (enabledConds.length === 0) {
        setIsScanning(false);
        setMatches([]);
        setScannedCount(0);
        setMatchedCount(0);
        setUniverseSize(undefined);
        setIsPartialScan(false);
        setElapsedMs(undefined);
        setRunErrorNote('Enable at least one filter row to run a scan.');
        return;
      }

      const tfSet = new Set<string>();
      for (const c of enabledConds) {
        if (c.left.kind !== 'number') tfSet.add(c.left.timeframe);
        if (c.right.kind !== 'number') tfSet.add(c.right.timeframe);
      }
      const targetCount = instruments.filter((inst) => {
        if (params.seg === 'FNO_INDICES') return inst.category === 'INDEX';
        if (params.seg === 'FNO_STOCKS') return inst.category === 'STOCK';
        return true;
      }).length;

      setActiveScanMeta({
        tfs: tfSet.size > 0 ? Array.from(tfSet) : ['1D'],
        count: targetCount,
      });
      setIsScanning(true);
      setRunErrorNote(null);
      try {
        const res = await runLiveScanner({
          segment: params.seg,
          match_mode: params.mode,
          limit: params.lim,
          conditions: params.conds,
          instruments,
          feedMode,
          feedConfig,
        });
        if (reqId !== scanRequestIdRef.current) return;
        setHasRunScan(true);
        setMatches(res.matches);
        setScanSource(res.source);
        setBackendSource(res.backendSource);
        setTimeframesUsed(res.timeframesUsed);
        setMatchedCount(res.matchedCount);
        setScannedCount(res.scannedCount);
        setUniverseSize(res.universeSize);
        setIsPartialScan(Boolean(res.partial));
        setElapsedMs(res.elapsedMs);
        setRunErrorNote(res.errorNote ?? null);
      } finally {
        if (reqId === scanRequestIdRef.current) {
          setIsScanning(false);
        }
      }
    },
    [instruments, feedMode, feedConfig]
  );

  const loadPresetsFromBackend = useCallback(
    async (autoApplyFirst = false) => {
      setIsLoadingPresets(true);
      try {
        const [res, metaRes] = await Promise.all([
          fetchBackendScannerPresets(feedConfig),
          fetchBackendScannerMeta(feedConfig),
        ]);
        setPresets(res.presets);
        setPresetSource(res.source);

        const knownMetricValues = new Set(
          SCANNER_METRICS.map((m) => m.value as string)
        );
        setExtraMetaMetrics(
          metaRes.metrics.filter((m) => !knownMetricValues.has(m.value))
        );

        if (autoApplyFirst && res.presets.length > 0) {
          const first = res.presets[0];
          const cloned = first.conditions.map((c, idx) =>
            normalizeCondition(c, idx, first.id)
          );
          const nextLimit = first.limit ?? 50;
          setActivePresetId(first.id);
          setEditingPresetName(first.name);
          setActiveSavedScanId('');
          setHasUnsavedEdits(false);
          setSegment(first.segment);
          setMatchMode(first.match_mode);
          setLimit(nextLimit);
          setConditions(cloned);
          await executeScan({
            seg: first.segment,
            mode: first.match_mode,
            lim: nextLimit,
            conds: cloned,
          });
        } else if (autoApplyFirst) {
          await executeScan({
            seg: segment,
            mode: matchMode,
            lim: limit,
            conds: conditions,
          });
        }
      } finally {
        setIsLoadingPresets(false);
      }
    },
    [feedConfig, executeScan, segment, matchMode, limit, conditions]
  );

  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    void loadPresetsFromBackend(false);
  }, [loadPresetsFromBackend]);

  const didAutoRunCustomRef = useRef(false);
  useEffect(() => {
    if (scannerTab !== 'CUSTOM_RULES') return;
    if (didAutoRunCustomRef.current || hasRunScan || isScanning) return;
    didAutoRunCustomRef.current = true;
    void executeScan({
      seg: segment,
      mode: matchMode,
      lim: limit,
      conds: conditions,
    });
  }, [scannerTab, hasRunScan, isScanning, executeScan, segment, matchMode, limit, conditions]);

  const handleApplyPreset = (preset: BackendScannerPreset) => {
    const cloned = preset.conditions.map((c, idx) =>
      normalizeCondition(c, idx, preset.id)
    );
    const nextLimit = preset.limit ?? limit;
    setActivePresetId(preset.id);
    setEditingPresetName(preset.name);
    setActiveSavedScanId('');
    setHasUnsavedEdits(false);
    setIsSaveAsNewOpen(false);
    setSegment(preset.segment);
    setMatchMode(preset.match_mode);
    setLimit(nextLimit);
    setConditions(cloned);
    void executeScan({
      seg: preset.segment,
      mode: preset.match_mode,
      lim: nextLimit,
      conds: cloned,
    });
  };

  const makeBlankStarterCondition = () =>
    makeScannerCondition({
      left: makeOperand({
        timeframe: '1D',
        metric: 'close',
        period: 1,
        offset: 0,
      }),
      operator: 'gt',
      right: makeOperand({
        timeframe: '1D',
        metric: 'sma',
        period: 20,
        offset: 0,
      }),
    });

  const handleResetOwnScanner = () => {
    scanRequestIdRef.current++;
    setIsScanning(false);
    setActivePresetId('');
    setEditingPresetName(null);
    setActiveSavedScanId('');
    setHasUnsavedEdits(false);
    setIsSaveAsNewOpen(false);
    setSegment('FNO_STOCKS');
    setMatchMode('ALL');
    setLimit(50);
    setConditions([makeBlankStarterCondition()]);
    setHasRunScan(false);
    setScanSource('BACKEND');
    setBackendSource(undefined);
    setMatches([]);
    setMatchedCount(undefined);
    setScannedCount(0);
    setElapsedMs(undefined);
    setRunErrorNote(null);
  };

  const handleAddFilter = (insertAfterIdx?: number) => {
    setActivePresetId('');
    setHasUnsavedEdits(true);
    const nextCond = makeBlankStarterCondition();
    setConditions((prev) => {
      if (
        typeof insertAfterIdx === 'number' &&
        insertAfterIdx >= 0 &&
        insertAfterIdx < prev.length
      ) {
        const copy = [...prev];
        copy.splice(insertAfterIdx + 1, 0, nextCond);
        return copy;
      }
      return [...prev, nextCond];
    });
  };

  const handleDuplicateCondition = (cond: ScannerCondition, idx: number) => {
    setActivePresetId('');
    setHasUnsavedEdits(true);
    const cloned = normalizeCondition(cond, conditions.length, 'dup');
    setConditions((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, cloned);
      return next;
    });
  };

  const handleDeleteCondition = (id: string) => {
    setActivePresetId('');
    setHasUnsavedEdits(true);
    setConditions((prev) => prev.filter((c) => c.id !== id));
  };

  const handleUpdateCondition = (
    id: string,
    patch: Partial<ScannerCondition>
  ) => {
    setActivePresetId('');
    setHasUnsavedEdits(true);
    setConditions((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const handleSetRowConnector = (
    prevCond: ScannerCondition,
    nextLogic: 'AND' | 'OR'
  ) => {
    setActivePresetId('');
    setHasUnsavedEdits(true);
    if (matchMode !== 'CUSTOM') {
      const inheritedLogic: 'AND' | 'OR' =
        matchMode === 'ANY' ? 'OR' : 'AND';
      setMatchMode('CUSTOM');
      setConditions((prev) =>
        prev.map((c) =>
          c.id === prevCond.id
            ? { ...c, logic_to_next: nextLogic }
            : { ...c, logic_to_next: inheritedLogic }
        )
      );
      return;
    }
    handleUpdateCondition(prevCond.id, { logic_to_next: nextLogic });
  };

  const showTimedNotice = (msg: string) => {
    setSaveNotice(msg);
    window.setTimeout(() => setSaveNotice(null), 2200);
  };

  const handleSaveScanner = () => {
    const trimmed = scannerNameInput.trim();
    if (!trimmed || conditions.length === 0) return;
    const newPreset: SavedScannerPreset = {
      id: `saved-${Date.now()}`,
      name: trimmed,
      segment,
      match_mode: matchMode,
      limit,
      conditions: conditions.map((c, idx) =>
        normalizeCondition(c, idx, 'saved')
      ),
      createdAt: new Date().toLocaleTimeString('en-IN', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    const nextList = [
      newPreset,
      ...savedScanners.filter(
        (s) => s.name.toLowerCase() !== trimmed.toLowerCase()
      ),
    ].slice(0, 20);
    setSavedScanners(nextList);
    persistSavedScanners(nextList);
    setActiveSavedScanId(newPreset.id);
    setActivePresetId('');
    setEditingPresetName(null);
    setHasUnsavedEdits(false);
    setScannerNameInput('');
    setIsSavingOpen(false);
    setIsSaveAsNewOpen(false);
    showTimedNotice(`Saved "${trimmed}"`);
  };

  const handleUpdateActiveSaved = () => {
    if (!activeSavedScanId || conditions.length === 0) return;
    const existing = savedScanners.find((s) => s.id === activeSavedScanId);
    if (!existing) return;
    const updated: SavedScannerPreset = {
      ...existing,
      segment,
      match_mode: matchMode,
      limit,
      conditions: conditions.map((c, idx) =>
        normalizeCondition(c, idx, 'saved')
      ),
    };
    const nextList = savedScanners.map((s) =>
      s.id === activeSavedScanId ? updated : s
    );
    setSavedScanners(nextList);
    persistSavedScanners(nextList);
    setHasUnsavedEdits(false);
    showTimedNotice(`Updated "${existing.name}"`);
  };

  const handleDuplicateSavedScan = (saved: SavedScannerPreset) => {
    const baseName = `${saved.name} (Copy)`;
    let candidate = baseName;
    let counter = 2;
    while (
      savedScanners.some(
        (s) => s.name.toLowerCase() === candidate.toLowerCase()
      )
    ) {
      candidate = `${saved.name} (Copy ${counter++})`;
    }
    const copyPreset: SavedScannerPreset = {
      id: `saved-${Date.now()}`,
      name: candidate,
      segment: saved.segment,
      match_mode: saved.match_mode,
      limit: saved.limit,
      conditions: saved.conditions.map((c, idx) =>
        normalizeCondition(c, idx, 'dup-saved')
      ),
      createdAt: new Date().toLocaleTimeString('en-IN', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    const nextList = [copyPreset, ...savedScanners].slice(0, 20);
    setSavedScanners(nextList);
    persistSavedScanners(nextList);
    setActiveSavedScanId(copyPreset.id);
    setActivePresetId('');
    setEditingPresetName(null);
    setHasUnsavedEdits(false);
    setSegment(copyPreset.segment);
    setMatchMode(copyPreset.match_mode);
    setLimit(copyPreset.limit);
    setConditions(copyPreset.conditions);
    showTimedNotice(`Duplicated as "${candidate}"`);
  };

  const handleOpenSaveAsNew = (suggestedName: string) => {
    setScannerNameInput(suggestedName);
    setIsSavingOpen(false);
    setIsSaveAsNewOpen(true);
  };

  const handleLoadSaved = (saved: SavedScannerPreset) => {
    const cloned = saved.conditions.map((c, idx) =>
      normalizeCondition(c, idx, 'loaded')
    );
    setActivePresetId('');
    setEditingPresetName(null);
    setActiveSavedScanId(saved.id);
    setHasUnsavedEdits(false);
    setIsSaveAsNewOpen(false);
    setSegment(saved.segment);
    setMatchMode(saved.match_mode);
    setLimit(saved.limit);
    setConditions(cloned);
    void executeScan({
      seg: saved.segment,
      mode: saved.match_mode,
      lim: saved.limit,
      conds: cloned,
    });
  };

  const handleCommitRenameSaved = (id: string) => {
    const trimmed = renameInput.trim();
    if (!trimmed) {
      setRenamingScanId(null);
      return;
    }
    const nextList = savedScanners.map((s) =>
      s.id === id ? { ...s, name: trimmed } : s
    );
    setSavedScanners(nextList);
    persistSavedScanners(nextList);
    setRenamingScanId(null);
    setRenameInput('');
    showTimedNotice(`Renamed to "${trimmed}"`);
  };

  const handleDeleteSaved = (id: string) => {
    const nextList = savedScanners.filter((s) => s.id !== id);
    setSavedScanners(nextList);
    persistSavedScanners(nextList);
    if (activeSavedScanId === id) {
      setActiveSavedScanId('');
      setHasUnsavedEdits(false);
    }
    if (renamingScanId === id) {
      setRenamingScanId(null);
    }
  };

  const jsonPayloadPreview = useMemo(
    () =>
      JSON.stringify(
        buildScannerRunPayload({
          segment,
          match_mode: matchMode,
          limit,
          conditions,
        }),
        null,
        2
      ),
    [segment, matchMode, limit, conditions]
  );

  const filteredMatches = useMemo(() => {
    const q = resultFilter.trim().toUpperCase();
    const rows = q
      ? matches.filter(
          (m) =>
            m.symbol.toUpperCase().includes(q) ||
            (m.name && m.name.toUpperCase().includes(q)) ||
            m.signal.toUpperCase().includes(q)
        )
      : [...matches];

    rows.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'symbol') cmp = a.symbol.localeCompare(b.symbol);
      else if (sortBy === 'ltp') cmp = a.ltp - b.ltp;
      else if (sortBy === 'chgPct') cmp = a.chgPct - b.chgPct;
      else cmp = a.volume - b.volume;
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return rows;
  }, [matches, resultFilter, sortBy, sortDir]);

  const toggleSort = (col: 'symbol' | 'ltp' | 'chgPct' | 'volume') => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'symbol' ? 'asc' : 'desc');
    }
  };

  const displayMatchedTotal = matchedCount ?? filteredMatches.length;
  const activeSavedScan = useMemo(
    () => savedScanners.find((s) => s.id === activeSavedScanId) ?? null,
    [savedScanners, activeSavedScanId]
  );

  return (
    <section
      aria-label="F&O Market Scanner"
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs"
    >
      {/* Top Scanner Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div
          role="tablist"
          aria-label="Scanner modes"
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-slate-100/80 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scannerTab === 'INDEX_ALIGNED'}
            onClick={() => setScannerTab('INDEX_ALIGNED')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              scannerTab === 'INDEX_ALIGNED'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Index-Aligned Volume Scanner (15m / 1H)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scannerTab === 'CUSTOM_RULES'}
            onClick={() => setScannerTab('CUSTOM_RULES')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
              scannerTab === 'CUSTOM_RULES'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Custom Rule Screener
          </button>
        </div>

        <span className="text-[11px] text-slate-500">
          {scannerTab === 'INDEX_ALIGNED'
            ? 'Readymade index trend & F&O volume breakout momentum'
            : 'Chartink-style multi-timeframe F&O rule builder'}
        </span>
      </div>

      {scannerTab === 'INDEX_ALIGNED' ? (
        <IndexAlignedScannerPanel
          feedConfig={feedConfig}
          isMarketOpen={isMarketOpen}
          onOpenSymbolChart={onOpenSymbolChart}
          onOpenSymbolOptionChain={onOpenSymbolOptionChain}
        />
      ) : (
        <>
      {/* 1. Chartink-Style Single Sentence Header Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-700 sm:text-sm">
          <span>Stock</span>
          <select
            aria-label="Filter match mode"
            value={matchMode}
            onChange={(e) => {
              setMatchMode(e.target.value as ScannerMatchMode);
              setActivePresetId('');
              setHasUnsavedEdits(true);
            }}
            className="h-7 rounded border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-orange-700 focus:border-orange-500 focus:outline-none"
          >
            <option value="ALL">passes all (AND)</option>
            <option value="ANY">passes any (OR)</option>
            <option value="CUSTOM">matches custom (AND/OR)</option>
          </select>
          <span>of the below filters in</span>
          <select
            aria-label="Scanner segment"
            value={segment}
            onChange={(e) => {
              setSegment(e.target.value as ScannerSegment);
              setActivePresetId('');
              setHasUnsavedEdits(true);
            }}
            className="h-7 rounded border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 focus:border-orange-500 focus:outline-none"
          >
            <option value="FNO_STOCKS">F&amp;O Stocks</option>
            <option value="FNO_INDICES">F&amp;O Indices</option>
            <option value="FNO_ALL">All F&amp;O</option>
          </select>
          <span>segment:</span>
        </div>

        {/* Right Side: Preset Selector + My Scans Selector + Save Scan */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Presets Dropdown + Refresh */}
          <div className="flex items-center">
            <select
              aria-label="Select preset scanner"
              value={activePresetId}
              onChange={(e) => {
                const found = presets.find((p) => p.id === e.target.value);
                if (found) handleApplyPreset(found);
              }}
              className="h-7 max-w-[190px] rounded-l border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="">
                {activeSavedScanId ? 'Preset: None (My Scan)' : 'Presets...'}
              </option>
              <optgroup
                label={
                  presetSource === 'BACKEND'
                    ? 'Live Backend Presets'
                    : 'Built-in Presets'
                }
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={() => void loadPresetsFromBackend(false)}
              disabled={isLoadingPresets}
              title="Refresh presets from backend"
              className="inline-flex h-7 items-center justify-center rounded-r border border-l-0 border-slate-300 bg-slate-50 px-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingPresets ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* My Scans (Own Scanner) Quick Selector + Manager Toggle */}
          <div className="flex items-center">
            <select
              aria-label="My Scans selector"
              value={activeSavedScanId}
              onChange={(e) => {
                const found = savedScanners.find((s) => s.id === e.target.value);
                if (found) handleLoadSaved(found);
              }}
              className="h-7 max-w-[175px] rounded-l border border-slate-300 bg-white px-2 text-xs font-medium text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="">My Scans ({savedScanners.length})</option>
              {savedScanners.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsMyScansOpen((v) => !v)}
              title="Manage My Scans (save, rename, delete)"
              aria-expanded={isMyScansOpen}
              className={`inline-flex h-7 items-center gap-1 rounded-r border border-l-0 px-2 text-xs font-semibold transition-colors ${
                isMyScansOpen
                  ? 'border-orange-500 bg-orange-50 text-orange-700'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Manage</span>
            </button>
          </div>

          {activeSavedScanId && (
            <button
              type="button"
              onClick={handleUpdateActiveSaved}
              title="Overwrite active saved scan with current rules"
              className="inline-flex h-7 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              Update
            </button>
          )}

          {isSavingOpen ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={scannerNameInput}
                onChange={(e) => setScannerNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveScanner();
                  if (e.key === 'Escape') setIsSavingOpen(false);
                }}
                placeholder="My scan name..."
                autoFocus
                className="h-7 w-32 rounded border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveScanner}
                disabled={!scannerNameInput.trim() || conditions.length === 0}
                className="h-7 rounded bg-slate-900 px-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsSavingOpen(false)}
                className="inline-flex h-7 items-center rounded border border-slate-300 px-1.5 text-slate-500 hover:text-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsSavingOpen(true)}
              className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Bookmark className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Save Scan
            </button>
          )}
          {saveNotice && (
            <span className="text-xs font-medium text-emerald-600">
              {saveNotice}
            </span>
          )}
        </div>
      </div>

      {/* My Scans (Own Scanner) Manager Drawer */}
      {isMyScansOpen && (
        <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/80 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">
                My Scans ({savedScanners.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Saved locally in browser · click a scan to load &amp; run
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={scannerNameInput}
                onChange={(e) => setScannerNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveScanner();
                }}
                placeholder="Save current rules as..."
                className="h-6 w-44 rounded border border-slate-300 bg-white px-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveScanner}
                disabled={!scannerNameInput.trim() || conditions.length === 0}
                className="h-6 rounded bg-orange-600 px-2.5 text-[11px] font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
              >
                Save to My Scans
              </button>
              <button
                type="button"
                onClick={() => setIsMyScansOpen(false)}
                aria-label="Close My Scans drawer"
                className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {savedScanners.length === 0 ? (
            <div className="rounded border border-dashed border-slate-300 bg-white px-3 py-3 text-center text-[11px] text-slate-500">
              No saved scans yet. Build your conditions below and type a name above to save your own scanner.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {savedScanners.map((saved) => {
                const isActive = activeSavedScanId === saved.id;
                const isRenaming = renamingScanId === saved.id;
                return (
                  <div
                    key={saved.id}
                    className={`inline-flex items-center overflow-hidden rounded border text-xs ${
                      isActive
                        ? 'border-orange-400 bg-orange-50/70'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex items-center gap-1 px-1.5 py-0.5">
                        <input
                          type="text"
                          value={renameInput}
                          onChange={(e) => setRenameInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleCommitRenameSaved(saved.id);
                            } else if (e.key === 'Escape') {
                              setRenamingScanId(null);
                            }
                          }}
                          autoFocus
                          className="h-5 w-28 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleCommitRenameSaved(saved.id)}
                          title="Confirm rename"
                          className="rounded p-0.5 text-emerald-600 hover:bg-emerald-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingScanId(null)}
                          title="Cancel rename"
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleLoadSaved(saved)}
                          className={`px-2 py-1 font-medium transition-colors ${
                            isActive
                              ? 'text-orange-800'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-orange-700'
                          }`}
                        >
                          {saved.name}
                          <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                            ({saved.conditions.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Duplicate ${saved.name}`}
                          title="Duplicate scan"
                          onClick={() => handleDuplicateSavedScan(saved)}
                          className="border-l border-slate-200 px-1.5 py-1 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Rename ${saved.name}`}
                          title="Rename scan"
                          onClick={() => {
                            setRenamingScanId(saved.id);
                            setRenameInput(saved.name);
                          }}
                          className="border-l border-slate-200 px-1.5 py-1 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${saved.name}`}
                          title="Delete scan"
                          onClick={() => handleDeleteSaved(saved.id)}
                          className="border-l border-slate-200 px-1.5 py-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Active Editing Banner for Loaded My Scan or Preset */}
      {(activeSavedScan || editingPresetName) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
            activeSavedScan
              ? 'border-orange-200 bg-orange-50/70 text-slate-800'
              : 'border-slate-200 bg-slate-50/80 text-slate-700'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-500">
              {activeSavedScan ? 'Editing My Scan:' : 'Preset:'}
            </span>
            <span className="font-semibold text-slate-900">
              {activeSavedScan ? activeSavedScan.name : editingPresetName}
            </span>
            {hasUnsavedEdits && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                Modified
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeSavedScan && (
              <button
                type="button"
                onClick={handleUpdateActiveSaved}
                disabled={conditions.length === 0}
                className={`inline-flex h-6 items-center gap-1 rounded border px-2 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                  hasUnsavedEdits
                    ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                Update Scan
              </button>
            )}

            {isSaveAsNewOpen ? (
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  aria-label="New scan name"
                  value={scannerNameInput}
                  onChange={(e) => setScannerNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveScanner();
                    if (e.key === 'Escape') setIsSaveAsNewOpen(false);
                  }}
                  placeholder="New scan name..."
                  autoFocus
                  className="h-6 w-40 rounded border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveScanner}
                  disabled={!scannerNameInput.trim() || conditions.length === 0}
                  className="h-6 rounded bg-slate-900 px-2 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsSaveAsNewOpen(false)}
                  aria-label="Cancel Save as New"
                  className="inline-flex h-6 items-center rounded border border-slate-300 bg-white px-1 text-slate-500 hover:text-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  handleOpenSaveAsNew(
                    activeSavedScan
                      ? `${activeSavedScan.name} (Copy)`
                      : `${editingPresetName ?? 'My Scan'}${
                          hasUnsavedEdits ? ' (Custom)' : ''
                        }`
                  )
                }
                className="inline-flex h-6 items-center gap-1 rounded border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:border-orange-400 hover:text-orange-700"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                Save as New
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. Compact Single-Line Rule Rows */}
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        {conditions.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-slate-500">
            No filter rules configured. Click <strong>+ Add Filter</strong> below to start your own scan.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {conditions.map((cond, idx) => {
              const prevCond = idx > 0 ? conditions[idx - 1] : null;
              const connectorText =
                prevCond == null
                  ? null
                  : matchMode === 'ALL'
                  ? 'AND'
                  : matchMode === 'ANY'
                  ? 'OR'
                  : prevCond.logic_to_next;

              return (
                <div
                  key={cond.id}
                  className={`flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors hover:bg-slate-50/70 ${
                    cond.enabled ? '' : 'bg-slate-50 opacity-55'
                  }`}
                >
                  {/* Enable checkbox */}
                  <input
                    type="checkbox"
                    aria-label={`Enable filter row ${idx + 1}`}
                    checked={cond.enabled}
                    onChange={(e) =>
                      handleUpdateCondition(cond.id, {
                        enabled: e.target.checked,
                      })
                    }
                    className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                  />

                  {/* Explicit AND / OR Segmented Toggle before rules 2..N (maps to prevCond.logic_to_next) */}
                  {prevCond && connectorText && (
                    <div
                      role="group"
                      aria-label={`Logic connector before row ${idx + 1}`}
                      className="inline-flex shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-50"
                    >
                      <button
                        type="button"
                        onClick={() => handleSetRowConnector(prevCond, 'AND')}
                        className={`px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                          connectorText === 'AND'
                            ? 'bg-orange-600 text-white'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        AND
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetRowConnector(prevCond, 'OR')}
                        className={`border-l border-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                          connectorText === 'OR'
                            ? 'bg-purple-600 text-white'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        OR
                      </button>
                    </div>
                  )}

                  {/* Left side inline pills */}
                  <InlineOperandPills
                    side="left"
                    operand={cond.left}
                    extraMetaMetrics={extraMetaMetrics}
                    allowModeSwitch={true}
                    onChange={(left) =>
                      handleUpdateCondition(cond.id, { left })
                    }
                  />

                  {/* Operator pill (bold orange highlight) */}
                  <select
                    aria-label={`Filter row ${idx + 1} operator`}
                    value={cond.operator}
                    onChange={(e) =>
                      handleUpdateCondition(cond.id, {
                        operator: e.target.value as BackendOperator,
                      })
                    }
                    className="h-6 rounded border border-orange-200 bg-orange-50/70 px-1.5 text-xs font-bold text-orange-700 hover:border-orange-300 focus:border-orange-500 focus:outline-none"
                  >
                    {CHARTINK_OPERATORS.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  {/* Right side inline pills */}
                  <InlineOperandPills
                    side="right"
                    operand={cond.right}
                    extraMetaMetrics={extraMetaMetrics}
                    allowModeSwitch={true}
                    onChange={(right) =>
                      handleUpdateCondition(cond.id, { right })
                    }
                  />

                  {/* Compact Add-below, Duplicate & Delete Icons on the right */}
                  <div className="ml-auto flex shrink-0 items-center gap-0.5 pl-1">
                    <button
                      type="button"
                      onClick={() => handleAddFilter(idx)}
                      title="Add condition below this row"
                      className="rounded p-1 text-slate-400 hover:bg-orange-50 hover:text-orange-600"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateCondition(cond, idx)}
                      title="Duplicate filter row"
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete filter row ${idx + 1}`}
                      onClick={() => handleDeleteCondition(cond.id)}
                      title="Remove filter row"
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Bottom Action Bar (Just Like Chartink) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAddFilter()}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-orange-400 hover:text-orange-700"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Filter
            </button>

            <label className="inline-flex items-center gap-1 text-xs text-slate-500">
              <span>Max</span>
              <select
                aria-label="Result limit"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setActivePresetId('');
                  setHasUnsavedEdits(true);
                }}
                className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 font-mono text-xs font-semibold text-slate-800 focus:border-orange-500 focus:outline-none"
              >
                {[25, 50, 100, 200].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowJsonPayload((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            {showJsonPayload ? 'Hide Payload' : 'View Payload'}
          </button>
        </div>

        {showJsonPayload && (
          <pre className="max-h-56 overflow-auto rounded-md border border-slate-800 bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
            {jsonPayloadPreview}
          </pre>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void executeScan({
                  seg: segment,
                  mode: matchMode,
                  lim: limit,
                  conds: conditions,
                })
              }
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 px-4 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-orange-700 disabled:opacity-60"
            >
              {isScanning ? (
                <RefreshCw
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
              {isScanning ? 'Scanning...' : 'Run Scan'}
            </button>

            <button
              type="button"
              onClick={handleResetOwnScanner}
              title="Reset to a blank Own Scanner (1 empty filter)"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>

            {isScanning ? (
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-orange-700">
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Scanning {activeScanMeta.count || 'F&O'} symbols (
                  {activeScanMeta.tfs.join(', ') || '1D'})
                </span>
                <span className="font-mono text-[11px] tabular-nums text-orange-600">
                  {(scanElapsedMs / 1000).toFixed(1)}s / 50s
                </span>
              </div>
            ) : hasRunScan ? (
              <span className="text-xs text-slate-600">
                Showing{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {displayMatchedTotal}
                </strong>{' '}
                matched stocks out of{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {scannedCount}
                  {isPartialScan && universeSize && universeSize > scannedCount
                    ? `/${universeSize}`
                    : ''}
                </strong>{' '}
                scanned
                <span aria-hidden="true"> · </span>
                <span
                  className={
                    scanSource === 'BACKEND'
                      ? 'font-semibold text-emerald-700'
                      : 'text-slate-500'
                  }
                >
                  {scanSource === 'BACKEND'
                    ? backendSource || 'Live Backend'
                    : 'Backend Offline'}
                </span>
                {isPartialScan && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-medium text-amber-700">
                      Partial cached batch
                    </span>
                  </>
                )}
                {timeframesUsed && timeframesUsed.length > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {timeframesUsed.join(', ')}
                    </span>
                  </>
                )}
                {typeof elapsedMs === 'number' && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {elapsedMs} ms
                    </span>
                  </>
                )}
              </span>
            ) : (
              <span className="text-xs text-slate-500">
                Ready to scan live market data via FastAPI backend
              </span>
            )}
          </div>

          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              placeholder="Filter symbol..."
              className="h-7 w-44 rounded border border-slate-300 bg-white pl-7 pr-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none"
            />
          </label>
        </div>
        {isScanning && (
          <div
            role="progressbar"
            aria-label="Scanner execution progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(
              95,
              Math.max(8, Math.round((scanElapsedMs / 45000) * 95))
            )}
            className="space-y-1 rounded-md border border-orange-200 bg-orange-50/70 px-3 py-2"
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-orange-800">
              <span>
                Fetching &amp; evaluating {activeScanMeta.tfs.join(', ') || '1D'}{' '}
                candles across {activeScanMeta.count || 'F&O'} symbols...
              </span>
              <span className="font-mono tabular-nums">
                {Math.min(
                  95,
                  Math.max(8, Math.round((scanElapsedMs / 45000) * 95))
                )}
                % · {(scanElapsedMs / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-orange-100">
              <div
                style={{
                  width: `${Math.min(
                    95,
                    Math.max(8, Math.round((scanElapsedMs / 45000) * 95))
                  )}%`,
                }}
                className="h-full rounded-full bg-orange-500 transition-[width] duration-300 ease-out"
              />
            </div>
          </div>
        )}
      </div>

      {!isScanning && runErrorNote && (
        <div className="rounded border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
          {runErrorNote}
        </div>
      )}

      {/* 4. Compact Results Table */}
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-3 py-2">
                <button
                  type="button"
                  onClick={() => toggleSort('symbol')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Symbol {sortBy === 'symbol' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('ltp')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  LTP {sortBy === 'ltp' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('chgPct')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  % Chg {sortBy === 'chgPct' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('volume')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Volume {sortBy === 'volume' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">Today Range</th>
              <th className="px-3 py-2 text-right">Prev Range</th>
              <th className="px-3 py-2 text-right">Chart</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredMatches.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-7 text-center text-xs text-slate-500"
                >
                  {isScanning
                    ? 'Scanning live Upstox market data...'
                    : 'No stocks matched the active filter conditions.'}
                </td>
              </tr>
            ) : (
              filteredMatches.map((row) => {
                const isPos = row.chgPct >= 0;
                return (
                  <tr
                    key={row.symbol}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-3 py-1.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {row.symbol}
                        </span>
                        {row.name && (
                          <span className="truncate max-w-[180px] text-[11px] text-slate-500">
                            {row.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums font-semibold text-slate-800">
                      {row.ltp > 0
                        ? row.ltp.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : '—'}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-mono tabular-nums font-semibold ${
                        isPos ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {row.ltp > 0
                        ? `${isPos ? '+' : ''}${row.chgPct.toFixed(2)}%`
                        : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                      {row.volume > 0 ? row.volume.toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                      {typeof row.rangeToday === 'number'
                        ? row.rangeToday.toFixed(2)
                        : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">
                      {typeof row.range1d === 'number'
                        ? row.range1d.toFixed(2)
                        : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenSymbolChart(
                            row.symbol,
                            extractChartContextFromConditions(conditions)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-orange-400 hover:bg-orange-50 hover:text-orange-700"
                      >
                        <CandlestickChart
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        Chart
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
        </>
      )}
    </section>
  );
};
