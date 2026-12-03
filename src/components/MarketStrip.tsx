import React from 'react';
import { Activity, BarChart2, Info, Calendar, Radio, Wifi, WifiOff } from 'lucide-react';

export interface MarketStripProps {
  selectedSymbol: string;
  onSymbolChange: (symbol: string) => void;
  spotPrice: number;
  priceChange?: number;
  priceChangePct?: number;
  futPrice?: number;
  indiaVix?: number;
  ivp?: number;
  pcr?: number;
  maxPain?: number;
  expiry: string;
  expiries: string[];
  onExpiryChange: (expiry: string) => void;
  perLot: boolean;
  onPerLotChange: (val: boolean) => void;
  isLiveFeed: boolean;
  onToggleFeedMode: (live: boolean) => void;
  isWsConnected?: boolean;
  symbols?: string[];
  onOpenChart?: () => void;
  onOpenFutChart?: () => void;
  onOpenInfo?: () => void;
}

const DEFAULT_SYMBOLS = [
  'NIFTY',
  'BANKNIFTY',
  'FINNIFTY',
  'MIDCPNIFTY',
  'SENSEX',
  'BANKEX',
  'RELIANCE',
  'TCS',
  'HDFCBANK',
  'INFY',
  'ICICIBANK',
  'SBIN',
];

export const MarketStrip: React.FC<MarketStripProps> = ({
  selectedSymbol,
  onSymbolChange,
  spotPrice,
  priceChange,
  priceChangePct,
  futPrice,
  indiaVix = 14.95,
  ivp = 41,
  pcr = 0.79,
  maxPain = 0,
  expiry,
  expiries,
  onExpiryChange,
  perLot,
  onPerLotChange,
  isLiveFeed,
  onToggleFeedMode,
  isWsConnected = false,
  symbols = DEFAULT_SYMBOLS,
  onOpenChart,
  onOpenFutChart,
  onOpenInfo,
}) => {
  const safeSpot = Number(spotPrice) || 0;
  const rawPct = priceChangePct !== undefined && priceChangePct !== null ? Number(priceChangePct) : undefined;
  const rawPts = priceChange !== undefined && priceChange !== null ? Number(priceChange) : undefined;

  // Derive points from percentage if backend/WS only sent percentage, or vice versa
  let resolvedPts = rawPts ?? 0;
  let resolvedPct = rawPct ?? 0;

  if ((rawPts === undefined || rawPts === 0) && rawPct !== undefined && rawPct !== 0 && safeSpot > 0) {
    const prevClose = safeSpot / (1 + rawPct / 100);
    resolvedPts = safeSpot - prevClose;
  } else if ((rawPct === undefined || rawPct === 0) && rawPts !== undefined && rawPts !== 0 && safeSpot > 0) {
    const prevClose = safeSpot - rawPts;
    resolvedPct = prevClose !== 0 ? (rawPts / prevClose) * 100 : 0;
  }

  const isPositive = resolvedPts >= 0;
  const sign = isPositive ? '+' : '';
  const changeColor = isPositive ? 'text-emerald-600' : 'text-rose-600';

  const formatExpiryLabel = (exp: string) => {
    if (!exp) return 'Select Expiry';
    if (exp.includes('(')) return exp;
    try {
      const parsed = new Date(exp);
      if (!isNaN(parsed.getTime())) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const target = new Date(parsed);
        target.setHours(0, 0, 0, 0);
        const diffDays = Math.max(0, Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)));
        const dayStr = target.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
        return `${dayStr} (${diffDays}d)`;
      }
    } catch {
      // Fallback to raw expiry string
    }
    return exp;
  };

  return (
    <div className="w-full bg-white border-b border-slate-200 px-3 py-2 flex flex-col gap-2 text-xs text-slate-700 select-none">
      {/* Row 1: Symbol Selector, Spot Price + Points & % Change, Chart, Info, Expiry */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Symbol Dropdown */}
        <div className="relative flex items-center">
          <select
            value={selectedSymbol}
            onChange={(e) => onSymbolChange(e.target.value)}
            className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-md pl-2.5 pr-7 py-1.5 font-semibold text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            {symbols.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-2 text-slate-500 text-[10px]">▼</span>
        </div>

        {/* Spot Price + Points Change + Percentage Change */}
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {safeSpot.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className={`font-semibold tabular-nums ${changeColor}`}>
            {sign}
            {resolvedPts.toFixed(2)} ({sign}
            {resolvedPct.toFixed(2)}%)
          </span>
        </div>

        {/* Spot Chart Button */}
        <button
          type="button"
          onClick={onOpenChart}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors"
        >
          <BarChart2 className="w-3.5 h-3.5 text-slate-500" />
          <span>Chart</span>
        </button>

        {/* Info Button */}
        <button
          type="button"
          onClick={onOpenInfo}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors"
        >
          <Info className="w-3.5 h-3.5 text-blue-600" />
          <span>Info</span>
        </button>

        {/* Expiry Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 font-medium">Expiry</span>
          <div className="relative flex items-center">
            <select
              value={expiry}
              onChange={(e) => onExpiryChange(e.target.value)}
              className="appearance-none bg-white hover:bg-slate-50 border border-slate-300 rounded-md pl-2.5 pr-7 py-1 font-semibold text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              {expiries.map((exp) => (
                <option key={exp} value={exp}>
                  {formatExpiryLabel(exp)}
                </option>
              ))}
            </select>
            <Calendar className="pointer-events-none absolute right-2 w-3.5 h-3.5 text-slate-500" />
          </div>
        </div>
      </div>

      {/* Row 2: Fut Price, INDIAVIX, IVP, PCR, Max Pain, Per Lot, Mock Sim / Live Feed, Live WS */}
      <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100">
        {/* Futures Price */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">Fut Price</span>
          <span className="font-bold text-slate-900 tabular-nums">
            {(futPrice ?? safeSpot).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
          <button
            type="button"
            onClick={onOpenFutChart}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium"
          >
            <Activity className="w-3 h-3 text-slate-500" />
            <span>Chart</span>
          </button>
        </div>

        <span className="text-slate-300">|</span>

        {/* INDIA VIX */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500">INDIAVIX</span>
          <span className="font-bold text-slate-900 tabular-nums">{indiaVix.toFixed(2)}</span>
        </div>

        {/* IVP */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500">IVP</span>
          <span className="font-bold text-slate-900 tabular-nums">{ivp}</span>
        </div>

        {/* PCR */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500">PCR</span>
          <span className="font-bold text-slate-900 tabular-nums">{pcr.toFixed(2)}</span>
        </div>

        {/* Max Pain */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500">Max Pain</span>
          <span className="font-bold text-slate-900 tabular-nums">
            {maxPain > 0 ? maxPain.toLocaleString('en-IN') : '—'}
          </span>
        </div>

        <span className="text-slate-300">|</span>

        {/* Per Lot Toggle */}
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <span className="text-slate-600 font-medium">Per Lot</span>
          <button
            type="button"
            role="switch"
            aria-checked={perLot}
            onClick={() => onPerLotChange(!perLot)}
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              perLot ? 'bg-indigo-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                perLot ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </label>

        {/* Mock Sim / Live Feed Switch */}
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => onToggleFeedMode(false)}
            className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
              !isLiveFeed ? 'bg-slate-800 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Mock Sim
          </button>
          <button
            type="button"
            onClick={() => onToggleFeedMode(true)}
            className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
              isLiveFeed ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Live Feed
          </button>
        </div>

        {/* Live WS Status Pill */}
        <div
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
            isWsConnected
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}
        >
          {isWsConnected ? (
            <>
              <Radio className="w-3 h-3 text-emerald-600 animate-pulse" />
              <span>Live WS</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3 h-3 text-slate-400" />
              <span>WS Idle</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MarketStrip;
