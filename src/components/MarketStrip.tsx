import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  LineChart,
  Radio,
  Search,
  Settings,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ExpiryOption, FeedMode, LiveConnectionStatus } from '../types/options';
import { FnoInstrument, getBuiltinInstrument } from '../data/fnoInstruments';
import { formatPrice } from '../utils/strategyMath';

interface MarketStripProps {
  symbol: string;
  instruments?: FnoInstrument[];
  backendInstrumentsSynced?: boolean;
  onChangeSymbol: (symbol: string) => void;
  spot: number;
  prevClose: number;
  futPrice: number;
  indiaVix: number;
  ivp: number;
  pcr: number;
  maxPain: number;
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  onSelectExpiry: (expiryId: string) => void;
  perLot: boolean;
  onTogglePerLot: () => void;
  strikeSearch: string;
  onChangeStrikeSearch: (val: string) => void;
  feedMode: FeedMode;
  onChangeFeedMode: (mode: FeedMode) => void;
  liveStatus: LiveConnectionStatus;
  onOpenFeedSettings: () => void;
  activeChartMode?: 'SPOT' | 'FUT' | 'OPTION' | null;
  onOpenSpotChart?: () => void;
  onOpenFutChart?: () => void;
}

type InstrumentWithOptionalSegment = FnoInstrument & { segment?: string };

function getInstrumentSegment(inst: InstrumentWithOptionalSegment): 'INDEX' | 'STOCK' {
  const raw = String(inst?.category ?? inst?.segment ?? '').toUpperCase();
  return raw.includes('INDEX') || raw.includes('IDX') ? 'INDEX' : 'STOCK';
}

export const MarketStrip: React.FC<MarketStripProps> = ({
  symbol,
  instruments,
  backendInstrumentsSynced = false,
  onChangeSymbol,
  spot,
  prevClose,
  futPrice,
  indiaVix,
  ivp,
  pcr,
  maxPain,
  expiries,
  selectedExpiryId,
  onSelectExpiry,
  perLot,
  onTogglePerLot,
  strikeSearch,
  onChangeStrikeSearch,
  feedMode,
  onChangeFeedMode,
  liveStatus,
  onOpenFeedSettings,
  activeChartMode = null,
  onOpenSpotChart,
  onOpenFutChart,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | 'INDEX' | 'STOCK'>('ALL');
  const [symbolQuery, setSymbolQuery] = useState('');
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const safeSpot = Number(spot) || 0;
  const safePrevClose = Number(prevClose) || 0;
  const pointDiff =
    safeSpot > 0 && safePrevClose > 0
      ? Number((safeSpot - safePrevClose).toFixed(2))
      : 0;
  const pctDiff =
    safePrevClose > 0 && safeSpot > 0
      ? Number((((safeSpot - safePrevClose) / safePrevClose) * 100).toFixed(2))
      : 0;
  const isPositive = pointDiff >= 0;

  const instrumentList = useMemo<InstrumentWithOptionalSegment[]>(
    () => (instruments && instruments.length > 0 ? instruments : [getBuiltinInstrument(symbol)]),
    [instruments, symbol]
  );

  const activeInstrument = useMemo<InstrumentWithOptionalSegment>(
    () =>
      instrumentList.find(
        (inst) => String(inst?.symbol ?? '').toUpperCase() === String(symbol ?? '').toUpperCase()
      ) || getBuiltinInstrument(symbol),
    [instrumentList, symbol]
  );

  const activeSegment = getInstrumentSegment(activeInstrument);

  const indexCount = useMemo(
    () => instrumentList.filter((i) => getInstrumentSegment(i) === 'INDEX').length,
    [instrumentList]
  );
  const stockCount = useMemo(
    () => instrumentList.filter((i) => getInstrumentSegment(i) === 'STOCK').length,
    [instrumentList]
  );

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [dropdownOpen]);

  useEffect(() => {
    if (dropdownOpen) {
      const id = window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    } else {
      setSymbolQuery('');
    }
  }, [dropdownOpen]);

  const filteredInstruments = useMemo(() => {
    const q = String(symbolQuery ?? '').trim().toLowerCase();
    return instrumentList.filter((inst) => {
      const seg = getInstrumentSegment(inst);
      if (segmentFilter !== 'ALL' && seg !== segmentFilter) return false;
      if (!q) return true;
      const symStr = String(inst?.symbol ?? '').toLowerCase();
      const nameStr = String(inst?.name ?? '').toLowerCase();
      return symStr.includes(q) || nameStr.includes(q);
    });
  }, [instrumentList, segmentFilter, symbolQuery]);

  const statusBadge = useMemo(() => {
    if (feedMode === 'MOCK') {
      return {
        label: 'Mock Sim',
        dotClass: 'bg-amber-500',
        pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
        icon: <Activity className="h-3 w-3" aria-hidden="true" />,
      };
    }
    if (liveStatus === 'CONNECTED') {
      return {
        label: 'Live WS',
        dotClass: 'bg-emerald-500 animate-pulse',
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        icon: <Wifi className="h-3 w-3" aria-hidden="true" />,
      };
    }
    if (liveStatus === 'REST_POLLING') {
      return {
        label: 'Live REST',
        dotClass: 'bg-emerald-500',
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        icon: <Radio className="h-3 w-3" aria-hidden="true" />,
      };
    }
    if (liveStatus === 'CONNECTING') {
      return {
        label: 'Connecting',
        dotClass: 'bg-blue-500 animate-pulse',
        pillClass: 'border-blue-200 bg-blue-50 text-blue-800',
        icon: <Radio className="h-3 w-3" aria-hidden="true" />,
      };
    }
    return {
      label: 'Reconnecting',
      dotClass: 'bg-amber-500 animate-pulse',
      pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
      icon: <WifiOff className="h-3 w-3" aria-hidden="true" />,
    };
  }, [feedMode, liveStatus]);

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Left: Symbol Selector + Spot & Point/Percentage Change + Expiry */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Searchable F&O Index & Stock Selector */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={dropdownOpen}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50/80 px-3 py-1.5 text-left transition-colors hover:border-slate-400 hover:bg-slate-100"
            >
              <span className="font-mono text-sm font-bold text-slate-900">
                {String(activeInstrument.symbol ?? symbol)}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  activeSegment === 'INDEX'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {activeSegment}
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {dropdownOpen && (
              <div
                role="listbox"
                aria-label="Select F&O Index or Stock"
                className="absolute left-0 z-40 mt-1.5 w-80 max-w-[92vw] rounded-xl border border-slate-200 bg-white shadow-xl"
              >
                {/* Search Input */}
                <div className="border-b border-slate-100 p-2.5">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={symbolQuery}
                      onChange={(e) => setSymbolQuery(String(e.target.value ?? ''))}
                      placeholder="Search symbol or name (e.g. RELIANCE, INFY)..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                    />
                    {symbolQuery && (
                      <button
                        type="button"
                        onClick={() => setSymbolQuery('')}
                        aria-label="Clear symbol search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* Segment Filter Pills */}
                  <div className="mt-2 flex items-center gap-1">
                    {(
                      [
                        ['ALL', `All (${instrumentList.length})`],
                        ['INDEX', `Indices (${indexCount})`],
                        ['STOCK', `F&O Stocks (${stockCount})`],
                      ] as const
                    ).map(([segKey, segLabel]) => {
                      const active = segmentFilter === segKey;
                      return (
                        <button
                          key={segKey}
                          type="button"
                          onClick={() => setSegmentFilter(segKey)}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {segLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Instrument Rows */}
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 py-1">
                  {filteredInstruments.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-slate-500">
                      No F&amp;O symbol matches &ldquo;{symbolQuery}&rdquo;.
                    </div>
                  ) : (
                    filteredInstruments.map((inst) => {
                      const instSym = String(inst?.symbol ?? '');
                      const instSeg = getInstrumentSegment(inst);
                      const isSelected = instSym === symbol;
                      return (
                        <button
                          key={instSym}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onChangeSymbol(instSym);
                            setDropdownOpen(false);
                          }}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-blue-50/90 text-blue-900'
                              : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-900">
                                {instSym}
                              </span>
                              <span
                                className={`rounded px-1 py-0.2 text-[9px] font-bold uppercase ${
                                  instSeg === 'INDEX'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {instSeg}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {String(inst?.name ?? instSym)} · Lot {inst?.lotSize ?? '-'}
                            </div>
                          </div>
                          <div className="text-right font-mono shrink-0">
                            <div className="font-semibold text-slate-800">
                              {formatPrice(inst?.spot ?? 0)}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Footer Hint */}
                <div className="border-t border-slate-100 bg-slate-50/80 px-3 py-1.5 text-[10px] text-slate-500">
                  {backendInstrumentsSynced
                    ? 'Synced with NSE F&O instrument master'
                    : 'NSE F&O Indices & Stocks · Lot sizes auto-applied'}
                </div>
              </div>
            )}
          </div>

          {/* Spot Price + Point Change + Percentage Change */}
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-base font-bold text-slate-900">
              {formatPrice(safeSpot)}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${
                isPositive
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              <span>
                {isPositive ? '+' : ''}
                {pointDiff.toFixed(2)} pts
              </span>
              <span>
                ({isPositive ? '+' : ''}
                {pctDiff.toFixed(2)}%)
              </span>
            </span>
          </div>

          {onOpenSpotChart && (
            <button
              type="button"
              onClick={onOpenSpotChart}
              title={`Open ${symbol} Spot Candlestick Chart`}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                activeChartMode === 'SPOT'
                  ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              <LineChart className="h-3 w-3" aria-hidden="true" />
              <span>Chart</span>
            </button>
          )}

          <div className="hidden h-4 w-px bg-slate-200 sm:block" />

          {/* Expiry Selector */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="expiry-select" className="text-xs font-medium text-slate-500">
              Expiry
            </label>
            <div className="relative">
              <select
                id="expiry-select"
                value={String(selectedExpiryId ?? '')}
                onChange={(e) => onSelectExpiry(String(e.target.value ?? ''))}
                className="h-8 appearance-none rounded-md border border-slate-300 bg-white pl-2.5 pr-7 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:border-slate-400 focus:border-blue-500 focus:outline-none"
              >
                {(expiries ?? []).map((exp) => (
                  <option key={String(exp?.id ?? '')} value={String(exp?.id ?? '')}>
                    {String(exp?.label ?? exp?.id ?? '')}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* Center/Right: Market Metrics + Per Lot Toggle + Feed Mode Switcher */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="hidden items-center gap-3.5 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 font-mono xl:flex">
            <div className="inline-flex items-center gap-1.5">
              <span className="font-sans text-[11px] text-slate-500">Fut Price</span>
              <span className="font-semibold text-slate-800">{formatPrice(futPrice)}</span>
              {onOpenFutChart && (
                <button
                  type="button"
                  onClick={onOpenFutChart}
                  title={`Open ${symbol} Futures Candlestick Chart`}
                  className={`ml-0.5 inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 font-sans text-[10px] font-semibold transition-colors ${
                    activeChartMode === 'FUT'
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  <LineChart className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Chart</span>
                </button>
              )}
            </div>
            <span className="text-slate-300">|</span>
            <div>
              <span className="font-sans text-[11px] text-slate-500">INDIAVIX </span>
              <span className="font-semibold text-slate-800">{(Number(indiaVix) || 0).toFixed(2)}</span>
            </div>
            <span className="text-slate-300">|</span>
            <div>
              <span className="font-sans text-[11px] text-slate-500">IVP </span>
              <span className="font-semibold text-slate-800">{Number(ivp) || 0}</span>
            </div>
            <span className="text-slate-300">|</span>
            <div>
              <span className="font-sans text-[11px] text-slate-500">PCR </span>
              <span className="font-semibold text-slate-800">{(Number(pcr) || 0).toFixed(2)}</span>
            </div>
            <span className="text-slate-300">|</span>
            <div>
              <span className="font-sans text-[11px] text-slate-500">Max Pain </span>
              <span className="font-semibold text-slate-800">
                {(Number(maxPain) || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Strike Filter */}
          <div className="relative hidden md:block">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={String(strikeSearch ?? '')}
              onChange={(e) => onChangeStrikeSearch(String(e.target.value ?? ''))}
              placeholder="Filter strike..."
              aria-label="Filter strike"
              className="h-8 w-28 rounded-md border border-slate-300 bg-white pl-7 pr-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Per Lot Toggle */}
          <button
            type="button"
            onClick={onTogglePerLot}
            aria-pressed={perLot}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
              perLot
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Per Lot</span>
          </button>

          {/* Feed Mode Segmented Control (Mock Sim | Live Feed) */}
          <div
            role="group"
            aria-label="Market Data Feed Mode"
            className="inline-flex h-8 items-center rounded-lg border border-slate-300 bg-slate-100 p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeFeedMode('MOCK')}
              className={`h-7 rounded-md px-2.5 text-xs font-semibold transition-all ${
                feedMode === 'MOCK'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mock Sim
            </button>
            <button
              type="button"
              onClick={() => onChangeFeedMode('LIVE')}
              className={`h-7 rounded-md px-2.5 text-xs font-semibold transition-all ${
                feedMode === 'LIVE'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Feed
            </button>
          </div>

          {/* Connection Status Pill */}
          <div
            title={`Feed Mode: ${feedMode} · Status: ${liveStatus}`}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold ${statusBadge.pillClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusBadge.dotClass}`} />
            {statusBadge.icon}
            <span>{statusBadge.label}</span>
          </div>

          {/* Feed Config Button */}
          <button
            type="button"
            onClick={onOpenFeedSettings}
            title="Configure Live WebSocket / REST Feed"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Settings className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span className="hidden sm:inline">Feed</span>
          </button>
        </div>
      </div>
    </div>
  );
};