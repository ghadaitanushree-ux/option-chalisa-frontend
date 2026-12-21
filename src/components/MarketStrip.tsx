import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickChart,
  ChevronDown,
  Info,
  Search,
  X,
} from 'lucide-react';
import {
  ExpiryOption,
  FeedMode,
  LiveConnectionStatus,
} from '../types/options';
import { formatNiftyPrice } from '../utils/formatters';
import { getLotSize } from '../utils/strategyMath';
import { FnoInstrument } from '../data/fnoInstruments';

interface MarketStripProps {
  symbol: string;
  instruments: FnoInstrument[];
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
  onSelectExpiry: (id: string) => void;
  perLot: boolean;
  onTogglePerLot: () => void;
  strikeSearch: string;
  onChangeStrikeSearch: (val: string) => void;
  feedMode: FeedMode;
  onChangeFeedMode: (mode: FeedMode) => void;
  liveStatus: LiveConnectionStatus;
  onOpenFeedSettings: () => void;
  activeChartMode?: 'SPOT' | 'FUT' | 'OPTION' | null;
  onOpenSpotChart: () => void;
  onOpenFutChart: () => void;
}

type CategoryFilter = 'ALL' | 'INDEX' | 'STOCK';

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
  const [infoOpen, setInfoOpen] = useState(false);
  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');

  const pickerContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!symbolMenuOpen) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);

    const handleOutside = (e: MouseEvent) => {
      if (
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(e.target as Node)
      ) {
        setSymbolMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSymbolMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [symbolMenuOpen]);

  const activeInstrument = useMemo(
    () =>
      instruments.find((inst) => inst.symbol === symbol) || instruments[0],
    [instruments, symbol]
  );

  const indicesCount = useMemo(
    () => instruments.filter((i) => i.category === 'INDEX').length,
    [instruments]
  );
  const stocksCount = useMemo(
    () => instruments.filter((i) => i.category === 'STOCK').length,
    [instruments]
  );

  const filteredInstruments = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    return instruments.filter((inst) => {
      if (categoryFilter !== 'ALL' && inst.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inst.symbol.toLowerCase().includes(q) ||
        inst.name.toLowerCase().includes(q)
      );
    });
  }, [instruments, categoryFilter, symbolQuery]);

  const handleSelectInstrument = (sym: string) => {
    onChangeSymbol(sym);
    setSymbolMenuOpen(false);
    setSymbolQuery('');
  };

  const changePct = prevClose > 0 ? ((spot - prevClose) / prevClose) * 100 : 0;
  const isPositive = changePct >= 0;

  const safePcr =
    Number.isFinite(pcr) && pcr >= 0 && pcr <= 25 ? pcr : 0;

  const badgeConfig = (() => {
    if (feedMode === 'MOCK') {
      return {
        label: 'Mock',
        dotClass: 'bg-slate-400',
        containerClass: 'border-slate-200 bg-slate-100 text-slate-700',
      };
    }
    if (liveStatus === 'CONNECTED') {
      return {
        label: 'Live WS',
        dotClass: 'bg-emerald-500',
        containerClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };
    }
    if (liveStatus === 'REST_POLLING') {
      return {
        label: 'Live REST',
        dotClass: 'bg-emerald-500',
        containerClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };
    }
    return {
      label: liveStatus === 'CONNECTING' ? 'Connecting' : 'Reconnecting',
      dotClass: 'bg-amber-500',
      containerClass: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  })();

  return (
    <section
      aria-label="Market Metrics Bar"
      className="relative shrink-0 w-full border-b border-slate-200 bg-white"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-2.5 sm:px-6">
        {/* Left Cluster: Searchable F&O Symbol Picker + Spot + Spot Chart + Strike Filter + Info + Expiry */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Ticker Selector & Spot + Spot Chart + Strike Search */}
          <div
            ref={pickerContainerRef}
            className="relative flex items-center rounded-md border border-slate-300 bg-slate-50/70 px-2.5 py-1.5 focus-within:border-blue-500 focus-within:bg-white"
          >
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={symbolMenuOpen}
              aria-label="Select NSE F&O Index or Stock"
              onClick={() => setSymbolMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-xs font-bold text-slate-900 hover:bg-slate-200/60 focus:outline-none"
            >
              <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span>{symbol}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                  symbolMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <span className="ml-2 font-mono text-xs font-bold text-slate-900">
              {spot.toFixed(2)}
            </span>
            <span
              className={`ml-1.5 font-mono text-xs font-semibold ${
                isPositive ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {isPositive ? '+' : ''}
              {changePct.toFixed(2)}%
            </span>

            <button
              type="button"
              onClick={onOpenSpotChart}
              title={`Open ${symbol} Spot Candlestick Chart`}
              className={`ml-2 inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                activeChartMode === 'SPOT'
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-500 hover:text-blue-600'
              }`}
            >
              <CandlestickChart className="h-3 w-3" aria-hidden="true" />
              <span>Chart</span>
            </button>

            <span aria-hidden="true" className="mx-2 h-4 w-px bg-slate-300" />

            <input
              type="text"
              value={strikeSearch}
              onChange={(e) => onChangeStrikeSearch(e.target.value)}
              placeholder="Strike..."
              aria-label="Filter strike price"
              className="w-16 bg-transparent font-mono text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
            />
            {strikeSearch && (
              <button
                type="button"
                aria-label="Clear strike filter"
                onClick={() => onChangeStrikeSearch('')}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            )}

            {/* Searchable F&O Indices & Stocks Popover */}
            {symbolMenuOpen && (
              <div
                role="dialog"
                aria-label="NSE F&O Symbol Selector"
                className="absolute left-0 top-11 z-50 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96"
              >
                <div className="border-b border-slate-100 p-2.5 space-y-2">
                  <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 focus-within:border-blue-500 focus-within:bg-white">
                    <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={symbolQuery}
                      onChange={(e) => setSymbolQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && filteredInstruments.length > 0) {
                          e.preventDefault();
                          handleSelectInstrument(filteredInstruments[0].symbol);
                        }
                      }}
                      placeholder="Search NIFTY, BANKNIFTY, RELIANCE, HDFCBANK..."
                      className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                    {symbolQuery && (
                      <button
                        type="button"
                        aria-label="Clear symbol search"
                        onClick={() => setSymbolQuery('')}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Category Tabs */}
                  <div className="flex items-center gap-1 text-[11px]">
                    {(
                      [
                        ['ALL', `All (${instruments.length})`],
                        ['INDEX', `Indices (${indicesCount})`],
                        ['STOCK', `F&O Stocks (${stocksCount})`],
                      ] as const
                    ).map(([catKey, label]) => (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => setCategoryFilter(catKey)}
                        className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                          categoryFilter === catKey
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Matching Symbols List */}
                <div
                  role="listbox"
                  className="max-h-72 divide-y divide-slate-100 overflow-y-auto"
                >
                  {filteredInstruments.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                      No F&O symbol matches &ldquo;{symbolQuery}&rdquo;
                    </div>
                  ) : (
                    filteredInstruments.map((inst) => {
                      const active = inst.symbol === symbol;
                      const instChg =
                        inst.prevClose > 0
                          ? ((inst.spot - inst.prevClose) / inst.prevClose) * 100
                          : 0;
                      return (
                        <button
                          key={inst.symbol}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelectInstrument(inst.symbol)}
                          className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                            active
                              ? 'bg-blue-50/90'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">
                                {inst.symbol}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                                  inst.category === 'INDEX'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {inst.category === 'INDEX' ? 'IDX' : 'F&O'}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {inst.name}
                            </div>
                          </div>

                          <div className="shrink-0 text-right font-mono">
                            <div className="text-xs font-semibold text-slate-900">
                              {inst.spot.toLocaleString('en-IN', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </div>
                            <div className="flex items-center justify-end gap-1.5 text-[10px]">
                              <span className="text-slate-500">
                                Lot {inst.lotSize}
                              </span>
                              <span
                                className={
                                  instChg >= 0
                                    ? 'font-semibold text-emerald-600'
                                    : 'font-semibold text-rose-600'
                                }
                              >
                                {instChg >= 0 ? '+' : ''}
                                {instChg.toFixed(2)}%
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] text-slate-500">
                  <span>Showing {filteredInstruments.length} NSE F&amp;O symbols</span>
                  {backendInstrumentsSynced && (
                    <span className="font-semibold text-emerald-700">
                      Backend List Synced
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Info Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setInfoOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 whitespace-nowrap"
            >
              <Info className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>Info</span>
            </button>

            {infoOpen && (
              <div className="absolute left-0 top-9 z-40 w-72 rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-semibold text-slate-900">
                    {symbol} Contract Specs
                  </span>
                  <button
                    type="button"
                    onClick={() => setInfoOpen(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <dl className="mt-2.5 space-y-1.5 font-mono">
                  <div className="flex justify-between">
                    <dt className="font-sans text-slate-500">Lot Size</dt>
                    <dd className="font-semibold text-slate-900">
                      {getLotSize(symbol)} Qty
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="font-sans text-slate-500">Strike Step</dt>
                    <dd className="font-semibold text-slate-900">
                      {activeInstrument?.strikeStep ?? 50} pts
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="font-sans text-slate-500">Put-Call Ratio (PCR)</dt>
                    <dd className="font-semibold text-slate-900">{safePcr.toFixed(2)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="font-sans text-slate-500">Max Pain Strike</dt>
                    <dd className="font-semibold text-slate-900">
                      {maxPain.toLocaleString('en-IN')}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="font-sans text-slate-500">Spot–Fut Basis</dt>
                    <dd className="font-semibold text-emerald-700">
                      {futPrice - spot >= 0 ? '+' : ''}
                      {(futPrice - spot).toFixed(2)}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          {/* Expiry Selector */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="expiry-selector"
              className="text-xs font-medium text-slate-500 whitespace-nowrap"
            >
              Expiry
            </label>
            <select
              id="expiry-selector"
              value={selectedExpiryId}
              onChange={(e) => onSelectExpiry(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 transition-colors hover:border-slate-400 focus:border-blue-500 focus:outline-none"
            >
              {expiries.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  {exp.shortLabel} ({exp.daysToExpiry}d)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right Cluster: Fut Price + Fut Chart, INDIAVIX, IVP, PCR, Max Pain, Per Lot, Feed Mode + Status */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 whitespace-nowrap">Fut Price</span>
            <span className="font-mono font-semibold text-slate-900">
              {formatNiftyPrice(futPrice)}
            </span>
            <button
              type="button"
              onClick={onOpenFutChart}
              title={`Open ${symbol} Futures Candlestick Chart`}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                activeChartMode === 'FUT'
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-500 hover:text-blue-600'
              }`}
            >
              <CandlestickChart className="h-3 w-3" aria-hidden="true" />
              <span>Chart</span>
            </button>
          </div>

          <span aria-hidden="true" className="hidden h-4 w-px bg-slate-200 sm:inline-block" />

          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-500 whitespace-nowrap">INDIAVIX</span>
            <span className="font-mono font-semibold text-slate-900">
              {indiaVix.toFixed(2)}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-500 whitespace-nowrap">IVP</span>
            <span className="font-mono font-semibold text-slate-900">{ivp}</span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-500 whitespace-nowrap">PCR</span>
            <span className="font-mono font-semibold text-slate-900">
              {safePcr.toFixed(2)}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="text-slate-500 whitespace-nowrap">Max Pain</span>
            <span className="font-mono font-semibold text-slate-900">
              {maxPain.toLocaleString('en-IN')}
            </span>
          </div>

          <span aria-hidden="true" className="hidden h-4 w-px bg-slate-200 sm:inline-block" />

          {/* Per Lot Toggle Switch */}
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-slate-700 whitespace-nowrap">
              Per Lot
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={perLot}
              aria-label="Toggle Per Lot OI display"
              onClick={onTogglePerLot}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                perLot
                  ? 'border-blue-600 bg-blue-600'
                  : 'border-slate-300 bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  perLot ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          <span aria-hidden="true" className="hidden h-4 w-px bg-slate-200 sm:inline-block" />

          {/* Live Feed / Mock Simulation Toggle + Connection Status Badge */}
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Feed mode"
              className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeFeedMode('MOCK')}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  feedMode === 'MOCK'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mock Sim
              </button>
              <button
                type="button"
                onClick={() => onChangeFeedMode('LIVE')}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  feedMode === 'LIVE'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Feed
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenFeedSettings}
              title="Open Feed Settings"
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${badgeConfig.containerClass}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${badgeConfig.dotClass}`}
              />
              <span>{badgeConfig.label}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
