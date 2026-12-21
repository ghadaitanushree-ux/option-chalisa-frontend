import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickChart,
  ChevronDown,
  Info,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { FnoInstrument } from '../data/fnoInstruments';
import {
  ExpiryOption,
  OptionChainRow,
  StrategyLeg,
  StrategyMetrics,
  StrategyPresetKey,
} from '../types/options';
import { getLotSize } from '../utils/strategyMath';
import { formatINR, formatSignedINR } from '../utils/formatters';

interface StrategyBuilderProps {
  symbol: string;
  instruments?: FnoInstrument[];
  onChangeSymbol?: (symbol: string) => void;
  prevClose?: number;
  futPrice?: number;
  pcr?: number;
  maxPain?: number;
  selectedExpiryId?: string;
  onSelectExpiry?: (id: string) => void;
  onOpenSpotChart?: () => void;
  onOpenSettings?: () => void;
  backendInstrumentsSynced?: boolean;
  legs: StrategyLeg[];
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  metrics: StrategyMetrics;
  spot: number;
  selectedLegId?: string | null;
  onSelectLeg?: (id: string) => void;
  onEditInChain?: (leg?: StrategyLeg) => void;
  onApplyPreset: (preset: StrategyPresetKey) => void;
  onAddCustomLeg: () => void;
  onUpdateLeg: (id: string, patch: Partial<StrategyLeg>) => void;
  onRemoveLeg: (id: string) => void;
  onClearLegs: () => void;
}

const PRESETS: { key: StrategyPresetKey; label: string }[] = [
  { key: 'LONG_STRADDLE', label: 'Long Straddle' },
  { key: 'SHORT_STRANGLE', label: 'Short Strangle' },
  { key: 'BULL_CALL_SPREAD', label: 'Bull Call Spread' },
  { key: 'IRON_CONDOR', label: 'Iron Condor' },
];

export const StrategyBuilder: React.FC<StrategyBuilderProps> = ({
  symbol,
  instruments = [],
  onChangeSymbol,
  prevClose = 0,
  futPrice = 0,
  pcr = 1,
  maxPain = 0,
  selectedExpiryId,
  onSelectExpiry,
  onOpenSpotChart,
  onOpenSettings,
  backendInstrumentsSynced = false,
  legs,
  chain,
  expiries,
  metrics,
  spot,
  selectedLegId = null,
  onSelectLeg,
  onEditInChain,
  onApplyPreset,
  onAddCustomLeg,
  onUpdateLeg,
  onRemoveLeg,
  onClearLegs,
}) => {
  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'INDEX' | 'STOCK'>('ALL');
  const [infoOpen, setInfoOpen] = useState(false);

  const pickerContainerRef = useRef<HTMLDivElement | null>(null);
  const infoContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!symbolMenuOpen && !infoOpen) return;
    let timer: number | undefined;
    if (symbolMenuOpen) {
      timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
    }
    const handleOutside = (e: MouseEvent) => {
      if (
        symbolMenuOpen &&
        pickerContainerRef.current &&
        !pickerContainerRef.current.contains(e.target as Node)
      ) {
        setSymbolMenuOpen(false);
      }
      if (
        infoOpen &&
        infoContainerRef.current &&
        !infoContainerRef.current.contains(e.target as Node)
      ) {
        setInfoOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSymbolMenuOpen(false);
        setInfoOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [symbolMenuOpen, infoOpen]);

  const activeInstrument = useMemo(
    () => instruments.find((i) => i.symbol === symbol),
    [instruments, symbol]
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

  const indicesCount = useMemo(
    () => instruments.filter((i) => i.category === 'INDEX').length,
    [instruments]
  );
  const stocksCount = instruments.length - indicesCount;
  const effectivePrevClose = prevClose > 0 ? prevClose : activeInstrument?.prevClose ?? spot;
  const spotChgPct =
    effectivePrevClose > 0 ? ((spot - effectivePrevClose) / effectivePrevClose) * 100 : 0;
  const isPositiveSpot = spotChgPct >= 0;
  const safePcr = Number.isFinite(pcr) ? pcr : 1;

  const handleSelectInstrument = (sym: string) => {
    onChangeSymbol?.(sym);
    setSymbolMenuOpen(false);
    setSymbolQuery('');
  };

  const selectedLeg =
    (selectedLegId ? legs.find((l) => l.id === selectedLegId) : undefined) ||
    legs.find((l) => l.enabled) ||
    legs[0];
  const getCurrentLtp = (strike: number, type: 'CE' | 'PE'): number => {
    const row = chain.find((r) => r.strike === strike);
    if (!row) return 0;
    return type === 'CE' ? row.call.ltp : row.put.ltp;
  };

  const breakevenDisplay =
    metrics.breakevens.length === 0
      ? '—'
      : metrics.breakevens
          .map((be) => {
            const pct = spot > 0 ? ((be - spot) / spot) * 100 : 0;
            const sign = pct >= 0 ? '+' : '';
            const formattedBe = be.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            });
            return `${formattedBe} (${sign}${pct.toFixed(1)}%)`;
          })
          .join(' · ');

  const isDebit = metrics.netPremium > 0;
  const isCredit = metrics.netPremium < 0;

  return (
    <section
      aria-label="Strategy Builder"
      className="flex flex-col rounded-lg border border-slate-200 bg-white shadow-xs xl:h-full xl:min-h-0"
    >
      {/* Sensibull-style Index Search Bar */}
      {onChangeSymbol && (
        <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-t-lg border-b border-slate-200 bg-white px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <div ref={pickerContainerRef} className="relative min-w-0">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={symbolMenuOpen}
                aria-label="Search NSE F&O Index or Stock"
                onClick={() => setSymbolMenuOpen((prev) => !prev)}
                className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs transition-colors hover:border-blue-400 hover:bg-white focus:border-blue-500 focus:outline-none"
              >
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="font-bold text-slate-900 whitespace-nowrap">
                  {symbol}
                </span>
                <span className="font-mono font-semibold text-slate-800 whitespace-nowrap">
                  {spot.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                <span
                  className={`font-mono text-[11px] font-semibold whitespace-nowrap ${
                    isPositiveSpot ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {isPositiveSpot ? '+' : ''}
                  {spotChgPct.toFixed(2)}%
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${
                    symbolMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {symbolMenuOpen && (
                <div
                  role="dialog"
                  aria-label="NSE F&O Symbol Selector"
                  className="absolute left-0 top-10 z-50 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-[360px]"
                >
                  <div className="space-y-2 border-b border-slate-100 p-2.5">
                    <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 focus-within:border-blue-500 focus-within:bg-white">
                      <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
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
                        placeholder="Search NIFTY, BANKNIFTY, RELIANCE..."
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

                    <div className="flex items-center gap-1 text-[11px]">
                      {(
                        [
                          ['ALL', `All (${instruments.length})`],
                          ['INDEX', `Indices (${indicesCount})`],
                          ['STOCK', `F&O (${stocksCount})`],
                        ] as const
                      ).map(([catKey, label]) => (
                        <button
                          key={catKey}
                          type="button"
                          onClick={() => setCategoryFilter(catKey)}
                          className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap shrink-0 ${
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

                  <div
                    role="listbox"
                    className="max-h-72 divide-y divide-slate-100 overflow-y-auto"
                  >
                    {filteredInstruments.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500">
                        No F&amp;O symbol matches &ldquo;{symbolQuery}&rdquo;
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
                              active ? 'bg-blue-50/90' : 'hover:bg-slate-50'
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
                    <span>{filteredInstruments.length} NSE F&amp;O symbols</span>
                    {backendInstrumentsSynced && (
                      <span className="font-semibold text-emerald-700">Synced</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {onOpenSpotChart && (
              <button
                type="button"
                onClick={onOpenSpotChart}
                title={`Open ${symbol} Live Chart`}
                aria-label={`Open ${symbol} Live Chart`}
                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-blue-400 hover:text-blue-600 shrink-0"
              >
                <CandlestickChart className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <div ref={infoContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setInfoOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 whitespace-nowrap"
              >
                <Info className="h-3 w-3 text-blue-600" aria-hidden="true" />
                <span>Info</span>
              </button>

              {infoOpen && (
                <div className="absolute left-0 top-9 z-40 w-64 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-900">
                      {symbol} Specs
                    </span>
                    <button
                      type="button"
                      onClick={() => setInfoOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <dl className="mt-2 space-y-1 font-mono">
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
                      <dt className="font-sans text-slate-500">PCR</dt>
                      <dd className="font-semibold text-slate-900">{safePcr.toFixed(2)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="font-sans text-slate-500">Max Pain</dt>
                      <dd className="font-semibold text-slate-900">
                        {maxPain.toLocaleString('en-IN')}
                      </dd>
                    </div>
                    {futPrice > 0 && (
                      <div className="flex justify-between">
                        <dt className="font-sans text-slate-500">Fut Price</dt>
                        <dd className="font-semibold text-slate-900">
                          {futPrice.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSelectExpiry && selectedExpiryId && (
              <select
                aria-label="Select Expiry"
                value={selectedExpiryId}
                onChange={(e) => onSelectExpiry(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px] font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {expiries.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    {exp.shortLabel} ({exp.daysToExpiry}d)
                  </option>
                ))}
              </select>
            )}

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Feed & Upstox Settings"
                aria-label="Feed & Upstox Settings"
                className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 shrink-0"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header & Quick Presets */}
      <div
        className={`sticky top-0 z-10 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-3.5 py-2.5 ${
          onChangeSymbol ? '' : 'rounded-t-lg'
        }`}
      >
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-xs font-bold text-slate-900 uppercase tracking-wide">
            {symbol} Strategy
          </h2>
          <span className="text-[11px] text-slate-500">
            1 Lot = {getLotSize(symbol)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onAddCustomLeg}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Leg</span>
          </button>

          {onEditInChain && (
            <button
              type="button"
              onClick={() => onEditInChain(selectedLeg)}
              title="Open Option Chain to edit strategy legs and strikes"
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}

          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => onApplyPreset(preset.key)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
          {legs.length > 0 && (
            <button
              type="button"
              onClick={onClearLegs}
              className="ml-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 whitespace-nowrap shrink-0"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards: Max Profit, Max Loss, Net Debit/Credit, POP, Breakevens */}
      <div className="grid shrink-0 grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 sm:grid-cols-5 sm:divide-y-0">
        <div className="px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500">Max Profit</div>
          <div className="mt-1 font-mono text-sm font-bold text-emerald-600">
            {metrics.maxProfit === 'UNLIMITED'
              ? 'Unlimited'
              : formatSignedINR(metrics.maxProfit, 2)}
          </div>
        </div>

        <div className="px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500">Max Loss</div>
          <div className="mt-1 font-mono text-sm font-bold text-rose-600">
            {metrics.maxLoss === 'UNLIMITED'
              ? 'Unlimited'
              : formatSignedINR(metrics.maxLoss, 2)}
          </div>
        </div>

        <div className="px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500">
            {isDebit ? 'Net Debit' : isCredit ? 'Net Credit' : 'Net Debit / Credit'}
          </div>
          <div
            className={`mt-1 font-mono text-sm font-bold ${
              isCredit
                ? 'text-emerald-600'
                : isDebit
                ? 'text-amber-700'
                : 'text-slate-800'
            }`}
          >
            {formatINR(Math.abs(metrics.netPremium), 2)}
            <span className="ml-1 font-sans text-[11px] font-normal text-slate-500">
              {isDebit ? 'Dr' : isCredit ? 'Cr' : ''}
            </span>
          </div>
        </div>

        <div className="px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500">POP</div>
          <div
            className={`mt-1 font-mono text-sm font-bold ${
              metrics.pop >= 50 ? 'text-emerald-600' : 'text-amber-700'
            }`}
          >
            {legs.some((l) => l.enabled) ? `${metrics.pop.toFixed(1)}%` : '—'}
          </div>
        </div>

        <div className="col-span-2 px-3.5 py-3 sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Breakevens</div>
          <div className="mt-1 font-mono text-xs font-semibold text-slate-900 leading-5">
            {breakevenDisplay}
          </div>
        </div>
      </div>

      {/* Portfolio Greeks + Estimated Margin Row */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-1.5 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
          <span className="text-slate-500">
            Delta{' '}
            <strong className="font-semibold text-slate-900">
              {metrics.netDelta >= 0 ? '+' : ''}
              {metrics.netDelta.toFixed(2)}
            </strong>
          </span>
          <span className="text-slate-500">
            Theta/day{' '}
            <strong
              className={`font-semibold ${
                metrics.netTheta >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(metrics.netTheta)}
            </strong>
          </span>
          <span className="text-slate-500">
            Vega{' '}
            <strong className="font-semibold text-slate-900">
              {formatSignedINR(metrics.netVega)}
            </strong>
          </span>
          <span className="text-slate-500">
            Gamma{' '}
            <strong className="font-semibold text-slate-900">
              {metrics.netGamma.toFixed(3)}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs text-slate-500">
          <span>
            Est. Margin{' '}
            <strong className="text-slate-800">
              {formatINR(metrics.estimatedMargin)}
            </strong>
          </span>
          <span>
            R:R <strong className="text-slate-800">{metrics.riskRewardRatio}</strong>
          </span>
        </div>
      </div>

      {/* Active Legs List */}
      <div className="min-h-0 flex-1 xl:overflow-y-auto overscroll-contain">
      {legs.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No option legs added yet
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Click <span className="font-semibold text-blue-600">+ Add Leg</span>, hover
            over any strike in the Option Chain and click{' '}
            <span className="font-semibold text-blue-600">B</span> or{' '}
            <span className="font-semibold text-orange-600">S</span>, or pick a preset
            strategy above.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80">
          {legs.map((leg) => {
            const liveLtp = getCurrentLtp(leg.strike, leg.type);
            const priceDiffers = liveLtp > 0 && Math.abs(liveLtp - leg.entryPrice) >= 0.1;
            const strikeExistsInChain = chain.some((r) => r.strike === leg.strike);
            const strikeOptions = strikeExistsInChain
              ? chain.map((r) => r.strike)
              : [leg.strike, ...chain.map((r) => r.strike)].sort((a, b) => a - b);

            const isSelected = selectedLegId === leg.id;

            return (
              <div
                key={leg.id}
                onClick={() => onSelectLeg?.(leg.id)}
                className={`flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 text-xs transition-opacity ${
                  isSelected ? 'bg-blue-50/50' : ''
                } ${leg.enabled ? 'opacity-100' : 'opacity-45'}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="checkbox"
                    checked={leg.enabled}
                    onChange={(e) =>
                      onUpdateLeg(leg.id, { enabled: e.target.checked })
                    }
                    aria-label={`Enable ${leg.side} ${leg.strike} ${leg.type}`}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600 cursor-pointer"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLeg(leg.id, {
                        side: leg.side === 'BUY' ? 'SELL' : 'BUY',
                      })
                    }
                    className={`w-11 rounded py-1 text-center font-bold transition-colors ${
                      leg.side === 'BUY'
                        ? 'border border-blue-200 bg-blue-50 text-blue-700'
                        : 'border border-orange-200 bg-orange-50 text-orange-700'
                    }`}
                  >
                    {leg.side}
                  </button>

                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                    {leg.symbol}
                  </span>

                  <select
                    aria-label="Leg expiry"
                    value={leg.expiry}
                    onChange={(e) =>
                      onUpdateLeg(leg.id, { expiry: e.target.value })
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {expiries.map((exp) => (
                      <option key={exp.id} value={exp.id}>
                        {exp.shortLabel}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Strike price"
                    value={leg.strike}
                    onChange={(e) => {
                      const nextStrike = Number(e.target.value);
                      const nextLtp = getCurrentLtp(nextStrike, leg.type);
                      onUpdateLeg(leg.id, {
                        strike: nextStrike,
                        entryPrice: nextLtp > 0 ? nextLtp : leg.entryPrice,
                      });
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1 font-mono font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    {strikeOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      const nextType = leg.type === 'CE' ? 'PE' : 'CE';
                      const nextLtp = getCurrentLtp(leg.strike, nextType);
                      onUpdateLeg(leg.id, {
                        type: nextType,
                        entryPrice: nextLtp > 0 ? nextLtp : leg.entryPrice,
                      });
                    }}
                    className="rounded border border-slate-300 bg-slate-50 px-2 py-1 font-mono font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    {leg.type}
                  </button>

                  <div className="flex items-center rounded border border-slate-300 bg-white">
                    <button
                      type="button"
                      aria-label="Decrease lots"
                      onClick={() =>
                        onUpdateLeg(leg.id, { lots: Math.max(1, leg.lots - 1) })
                      }
                      className="px-1.5 py-1 text-slate-500 hover:text-slate-900"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[66px] px-1 text-center font-mono text-slate-800">
                      {leg.lots}L ({leg.lots * getLotSize(leg.symbol)})
                    </span>
                    <button
                      type="button"
                      aria-label="Increase lots"
                      onClick={() => onUpdateLeg(leg.id, { lots: leg.lots + 1 })}
                      className="px-1.5 py-1 text-slate-500 hover:text-slate-900"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500">Entry</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      aria-label="Entry price"
                      value={leg.entryPrice}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (!Number.isNaN(val) && val >= 0) {
                          onUpdateLeg(leg.id, { entryPrice: val });
                        }
                      }}
                      className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    {priceDiffers && (
                      <button
                        type="button"
                        title={`Sync to live LTP ₹${liveLtp.toFixed(2)}`}
                        onClick={() =>
                          onUpdateLeg(leg.id, { entryPrice: liveLtp })
                        }
                        className="rounded p-1 text-blue-600 hover:bg-blue-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {onEditInChain && (
                    <button
                      type="button"
                      title={`Edit ${leg.strike} ${leg.type} in Option Chain`}
                      aria-label={`Edit ${leg.strike} ${leg.type} in Option Chain`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectLeg?.(leg.id);
                        onEditInChain(leg);
                      }}
                      className="rounded p-1 text-slate-400 transition-colors hover:bg-blue-50 hover:text-blue-600"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={`Remove ${leg.strike} ${leg.type} leg`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveLeg(leg.id);
                    }}
                    className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </section>
  );
};
