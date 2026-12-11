import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CandlestickChart,
  Clock,
  Layers,
  Play,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { FeedConfig } from '../types/options';
import { getNseMarketStatus } from '../utils/oiAlertEngine';
import {
  IndexAlignedDirection,
  IndexAlignedMatchRow,
  IndexAlignedScannerResult,
  IndexAlignedSymbol,
  IndexAlignedTimeframe,
  ScannerChartOpenContext,
  runIndexAlignedScanner,
} from '../utils/scannerEngine';

interface IndexAlignedScannerPanelProps {
  feedConfig: FeedConfig;
  isMarketOpen?: boolean;
  onOpenSymbolChart: (
    symbol: string,
    scannerContext?: ScannerChartOpenContext
  ) => void;
  onOpenSymbolOptionChain?: (symbol: string) => void;
}

const INDEX_OPTIONS: IndexAlignedSymbol[] = ['NIFTY', 'BANKNIFTY', 'SENSEX'];
const TIMEFRAME_OPTIONS: IndexAlignedTimeframe[] = ['15m', '1H'];
const DIRECTION_OPTIONS: Array<{
  value: IndexAlignedDirection;
  label: string;
}> = [
  { value: 'AUTO', label: 'Auto (Follow Index)' },
  { value: 'BULLISH', label: 'Force Bullish' },
  { value: 'BEARISH', label: 'Force Bearish' },
];

type SortColumn = 'symbol' | 'ltp' | 'chgPct' | 'volume' | 'volRatio' | 'rsi';

export const IndexAlignedScannerPanel: React.FC<
  IndexAlignedScannerPanelProps
> = ({
  feedConfig,
  isMarketOpen: isMarketOpenProp,
  onOpenSymbolChart,
  onOpenSymbolOptionChain,
}) => {
  const [indexSymbol, setIndexSymbol] = useState<IndexAlignedSymbol>('NIFTY');
  const [timeframe, setTimeframe] = useState<IndexAlignedTimeframe>('15m');
  const [direction, setDirection] = useState<IndexAlignedDirection>('AUTO');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanElapsedMs, setScanElapsedMs] = useState<number>(0);
  const [result, setResult] = useState<IndexAlignedScannerResult | null>(null);
  const [resultFilter, setResultFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortColumn>('volRatio');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [liveMarketOpen, setLiveMarketOpen] = useState<boolean>(() =>
    typeof isMarketOpenProp === 'boolean'
      ? isMarketOpenProp
      : getNseMarketStatus().isMarketOpen
  );

  const requestIdRef = useRef<number>(0);

  useEffect(() => {
    if (typeof isMarketOpenProp === 'boolean') {
      setLiveMarketOpen(isMarketOpenProp);
      return;
    }
    const syncMarketClock = () => {
      setLiveMarketOpen(getNseMarketStatus().isMarketOpen);
    };
    syncMarketClock();
    const id = window.setInterval(syncMarketClock, 30_000);
    return () => window.clearInterval(id);
  }, [isMarketOpenProp]);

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
    async (override?: {
      indexSymbol?: IndexAlignedSymbol;
      timeframe?: IndexAlignedTimeframe;
      direction?: IndexAlignedDirection;
    }) => {
      const reqId = ++requestIdRef.current;
      const targetIndex = override?.indexSymbol ?? indexSymbol;
      const targetTf = override?.timeframe ?? timeframe;
      const targetDir = override?.direction ?? direction;

      setIsScanning(true);
      try {
        const res = await runIndexAlignedScanner({
          indexSymbol: targetIndex,
          timeframe: targetTf,
          direction: targetDir,
          limit: 30,
          feedConfig,
        });
        if (reqId !== requestIdRef.current) return;
        setResult(res);
      } finally {
        if (reqId === requestIdRef.current) {
          setIsScanning(false);
        }
      }
    },
    [indexSymbol, timeframe, direction, feedConfig]
  );

  // Run initial readymade scan once when panel mounts
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    void executeScan();
  }, [executeScan]);

  // Optional 30s auto-refresh strictly during NSE market hours
  useEffect(() => {
    if (!autoRefresh || !liveMarketOpen) return undefined;
    const id = window.setInterval(() => {
      if (!isScanning) {
        void executeScan();
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, liveMarketOpen, isScanning, executeScan]);

  const handleToggleSort = (col: SortColumn) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'symbol' ? 'asc' : 'desc');
    }
  };

  const filteredMatches = useMemo<IndexAlignedMatchRow[]>(() => {
    const base = result?.matches ?? [];
    const q = resultFilter.trim().toUpperCase();
    const rows = q
      ? base.filter(
          (row) =>
            row.symbol.toUpperCase().includes(q) ||
            (row.name && row.name.toUpperCase().includes(q)) ||
            row.side.toUpperCase().includes(q)
        )
      : [...base];

    rows.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'symbol') cmp = a.symbol.localeCompare(b.symbol);
      else if (sortBy === 'ltp') cmp = a.ltp - b.ltp;
      else if (sortBy === 'chgPct') cmp = a.chgPct - b.chgPct;
      else if (sortBy === 'volume') cmp = a.volume - b.volume;
      else if (sortBy === 'rsi') cmp = a.rsi - b.rsi;
      else cmp = a.volRatio - b.volRatio;
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return rows;
  }, [result, resultFilter, sortBy, sortDir]);

  const handleOpenChart = (row: IndexAlignedMatchRow) => {
    const tf = result?.timeframe ?? timeframe;
    onOpenSymbolChart(row.symbol, {
      timeframe: tf,
      indicators: [
        { type: 'EMA', period: 20, label: 'EMA 20' },
        { type: 'RSI', period: 14, label: 'RSI (14)' },
        { type: 'VWAP', period: 1, label: 'VWAP' },
      ],
    });
  };

  const activeTrend = result?.indexTrend;
  const activeSide = result?.effectiveSide ?? 'NONE';
  const activeSourceLabel =
    result?.source === 'FREE_PREVIEW'
      ? 'Free Preview Feed'
      : result?.source === 'UPSTOX_LIVE_SCANNER'
      ? 'Upstox Live'
      : result?.source || 'Backend';

  return (
    <div className="space-y-3">
      {/* 1. Readymade Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
        <div className="flex flex-wrap items-center gap-3">
          {/* Index Selector Pills */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Index
            </span>
            <div
              role="group"
              aria-label="Select Index"
              className="inline-flex overflow-hidden rounded-md border border-slate-200 bg-white"
            >
              {INDEX_OPTIONS.map((idxOpt, i) => {
                const selected = indexSymbol === idxOpt;
                return (
                  <button
                    key={idxOpt}
                    type="button"
                    onClick={() => setIndexSymbol(idxOpt)}
                    className={`whitespace-nowrap px-2.5 py-1 text-xs font-semibold transition-colors ${
                      i > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      selected
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {idxOpt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timeframe Toggle */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Timeframe
            </span>
            <div
              role="group"
              aria-label="Select Timeframe"
              className="inline-flex overflow-hidden rounded-md border border-slate-200 bg-white"
            >
              {TIMEFRAME_OPTIONS.map((tfOpt, i) => {
                const selected = timeframe === tfOpt;
                return (
                  <button
                    key={tfOpt}
                    type="button"
                    onClick={() => setTimeframe(tfOpt)}
                    className={`whitespace-nowrap px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                      i > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      selected
                        ? 'bg-orange-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {tfOpt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Mode
            </span>
            <div
              role="group"
              aria-label="Select Scan Mode"
              className="inline-flex flex-wrap overflow-hidden rounded-md border border-slate-200 bg-white"
            >
              {DIRECTION_OPTIONS.map((opt, i) => {
                const selected = direction === opt.value;
                const activeTone =
                  opt.value === 'BULLISH'
                    ? 'bg-emerald-600 text-white'
                    : opt.value === 'BEARISH'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-900 text-white';
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDirection(opt.value)}
                    className={`whitespace-nowrap px-2.5 py-1 text-xs font-semibold transition-colors ${
                      i > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      selected
                        ? activeTone
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Auto-refresh + Run Readymade Scan */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            aria-pressed={autoRefresh}
            title={
              liveMarketOpen
                ? 'Automatically re-run every 30 seconds during NSE market hours'
                : 'NSE market is currently closed (09:15–15:30 IST). Auto-refresh resumes automatically during market hours.'
            }
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              autoRefresh
                ? liveMarketOpen
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {autoRefresh
                ? liveMarketOpen
                  ? 'Auto 30s: On'
                  : 'Auto: Market Closed'
                : 'Auto-Refresh (Mkt Hrs)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void executeScan()}
            disabled={isScanning}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-orange-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-orange-700 disabled:opacity-60"
          >
            {isScanning ? (
              <RefreshCw
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            )}
            {isScanning
              ? `Scanning ${(scanElapsedMs / 1000).toFixed(1)}s...`
              : 'Run Readymade Scan'}
          </button>
        </div>
      </div>

      {/* 2. Live Index Trend Banner */}
      {result && result.ok && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2.5 rounded-md border px-3 py-2 text-xs ${
            activeTrend === 'BULLISH'
              ? 'border-emerald-200 bg-emerald-50/70'
              : activeTrend === 'BEARISH'
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            {activeTrend === 'BULLISH' && (
              <span className="inline-flex items-center gap-1.5 rounded border border-emerald-300 bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                INDEX BULLISH -&gt; Scanning BUY Stocks with Volume
              </span>
            )}
            {activeTrend === 'BEARISH' && (
              <span className="inline-flex items-center gap-1.5 rounded border border-rose-300 bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
                <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                INDEX BEARISH -&gt; Scanning SELL Stocks with Volume
              </span>
            )}
            {activeTrend === 'SIDEWAYS' && (
              <span className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                INDEX SIDEWAYS -&gt; No Strong Trend (or use Force
                Bullish/Bearish)
              </span>
            )}

            {result.direction !== 'AUTO' && activeSide !== 'NONE' && (
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  activeSide === 'BUY'
                    ? 'border-emerald-300 bg-white text-emerald-800'
                    : 'border-rose-300 bg-white text-rose-800'
                }`}
              >
                Override: Scanning {activeSide} Stocks
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-slate-700">
            <span>
              <strong className="font-sans font-semibold text-slate-900">
                {result.indexSymbol}
              </strong>{' '}
              ({result.timeframe})
            </span>
            {result.indexClose !== null && (
              <span>
                Close:{' '}
                <strong className="text-slate-900">
                  {result.indexClose.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </span>
            )}
            {result.indexEma20 !== null && (
              <span>
                EMA(20):{' '}
                <strong className="text-slate-900">
                  {result.indexEma20.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </span>
            )}
            <span>
              VWAP:{' '}
              {result.indexVwap !== null && result.indexVwap > 0 ? (
                <strong className="text-slate-900">
                  {result.indexVwap.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              ) : (
                <span className="font-sans font-medium text-slate-500">
                  N/A (Index Vol 0)
                </span>
              )}
            </span>
            <span
              className={`font-sans font-semibold ${
                result.source === 'UPSTOX_LIVE_SCANNER'
                  ? 'text-emerald-700'
                  : 'text-slate-600'
              }`}
            >
              {activeSourceLabel}
            </span>
          </div>
        </div>
      )}

      {/* 3. Progress Bar while Scanning */}
      {isScanning && (
        <div
          role="progressbar"
          aria-label="Index-aligned scanner progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(
            95,
            Math.max(10, Math.round((scanElapsedMs / 35000) * 95))
          )}
          className="space-y-1 rounded-md border border-orange-200 bg-orange-50/70 px-3 py-2"
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-orange-800">
            <span>
              Evaluating {indexSymbol} trend ({timeframe}) &amp; F&amp;O volume
              momentum breakouts...
            </span>
            <span className="font-mono tabular-nums">
              {(scanElapsedMs / 1000).toFixed(1)}s
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-orange-100">
            <div
              style={{
                width: `${Math.min(
                  95,
                  Math.max(10, Math.round((scanElapsedMs / 35000) * 95))
                )}%`,
              }}
              className="h-full rounded-full bg-orange-500 transition-[width] duration-300 ease-out"
            />
          </div>
        </div>
      )}

      {/* 4. Error Notice */}
      {!isScanning && result && !result.ok && result.errorNote && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <span>{result.errorNote}</span>
          <button
            type="button"
            onClick={() => void executeScan()}
            className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
          >
            Retry Scan
          </button>
        </div>
      )}

      {/* 5. Sideways Skipped Quick Override Action */}
      {!isScanning && result?.ok && result.status === 'SIDEWAYS_SKIPPED' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2.5 text-xs text-amber-900">
          <span>
            {result.message ||
              `${result.indexSymbol} is consolidating sideways on ${result.timeframe}. Auto mode skips stock breakouts during choppy index sessions.`}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDirection('BULLISH');
                void executeScan({ direction: 'BULLISH' });
              }}
              className="rounded border border-emerald-600 bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              Scan Force Bullish (BUY)
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('BEARISH');
                void executeScan({ direction: 'BEARISH' });
              }}
              className="rounded border border-rose-600 bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
            >
              Scan Force Bearish (SELL)
            </button>
          </div>
        </div>
      )}

      {/* 6. Summary Strip & Search Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          {result && result.ok ? (
            <>
              <span>
                Showing{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {filteredMatches.length}
                </strong>{' '}
                matched stocks
                {result.totalScanned > 0 && (
                  <>
                    {' '}
                    out of{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
                      {result.totalScanned}
                      {result.universeSize > result.totalScanned
                        ? `/${result.universeSize}`
                        : ''}
                    </strong>{' '}
                    scanned
                  </>
                )}
              </span>
              {result.partial && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">
                    Partial cached batch
                  </span>
                </>
              )}
              {typeof result.elapsedMs === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {result.elapsedMs} ms
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="text-slate-500">
              Criteria: Close vs EMA(20), EMA(200/50), VWAP, RSI(14), Vol ≥ 1.5x
              SMA(20) &amp; 10-bar Breakout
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

      {/* 7. Responsive Results Table */}
      <div className="overflow-x-auto rounded-md border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-3 py-2">
                <button
                  type="button"
                  onClick={() => handleToggleSort('symbol')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Symbol{' '}
                  {sortBy === 'symbol' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-center">Signal</th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => handleToggleSort('ltp')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  LTP {sortBy === 'ltp' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => handleToggleSort('chgPct')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Change %{' '}
                  {sortBy === 'chgPct' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => handleToggleSort('volume')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Volume{' '}
                  {sortBy === 'volume' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => handleToggleSort('volRatio')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Vol Surge{' '}
                  {sortBy === 'volRatio'
                    ? sortDir === 'asc'
                      ? '↑'
                      : '↓'
                    : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => handleToggleSort('rsi')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  RSI(14){' '}
                  {sortBy === 'rsi' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                </button>
              </th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredMatches.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-7 text-center text-xs text-slate-500"
                >
                  {isScanning
                    ? `Scanning ${indexSymbol} trend & F&O volume momentum stocks...`
                    : result?.status === 'SIDEWAYS_SKIPPED'
                    ? 'No stocks scanned because index trend is sideways in Auto mode.'
                    : 'No F&O stocks matched all momentum & volume surge criteria for this timeframe.'}
                </td>
              </tr>
            ) : (
              filteredMatches.map((row) => {
                const isPos = row.chgPct >= 0;
                const isBuy = row.side === 'BUY';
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
                          <span className="max-w-[170px] truncate text-[11px] text-slate-500">
                            {row.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-1.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                          isBuy
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {row.side}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono font-semibold tabular-nums text-slate-800">
                      {row.ltp > 0
                        ? row.ltp.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : '—'}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-mono font-semibold tabular-nums ${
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
                    <td className="px-3 py-1.5 text-right font-mono font-bold tabular-nums text-orange-700">
                      {row.volRatio > 0 ? `${row.volRatio.toFixed(1)}x` : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700">
                      {row.rsi > 0 ? row.rsi.toFixed(1) : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenChart(row);
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-orange-400 hover:bg-orange-50 hover:text-orange-700"
                        >
                          <CandlestickChart
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Chart
                        </button>
                        {onOpenSymbolOptionChain && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenSymbolOptionChain(row.symbol);
                            }}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Layers
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Chain
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
