import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Radio, RefreshCw, X } from 'lucide-react';
import {
  FeedMode,
  LiveChainSnapshot,
  LiveConnectionStatus,
  LiveQuoteSnapshot,
  OptionChainRow,
  OptionType,
  OrderRecord,
  StrategyLeg,
  TradingMode,
} from '../types/options';
import { FnoInstrument } from '../data/fnoInstruments';
import { normalizeExpiryToIso } from '../utils/feedParser';
import { getATMStrike, getLotSize } from '../utils/strategyMath';
import { formatNiftyPrice, formatSignedINR } from '../utils/formatters';

function resolveLiveContractLtp(params: {
  symbol: string;
  expiry?: string;
  strike: number;
  type: OptionType;
  fallbackPrice: number;
  activeSymbol: string;
  activeExpiryId: string;
  activeChain: OptionChainRow[];
  liveChainsByKey: Record<string, LiveChainSnapshot>;
}): { ltp: number; isLiveMatched: boolean; matchedExpiry?: string } {
  const targetSym = params.symbol.trim().toUpperCase();
  const activeSym = params.activeSymbol.trim().toUpperCase();
  const targetExpIso = params.expiry ? normalizeExpiryToIso(params.expiry) : '';
  const activeExpIso = params.activeExpiryId
    ? normalizeExpiryToIso(params.activeExpiryId)
    : '';

  const pickRowLtp = (rows: OptionChainRow[]): number | null => {
    const row = rows.find((r) => r.strike === params.strike);
    if (!row) return null;
    const val = params.type === 'CE' ? row.call.ltp : row.put.ltp;
    return Number.isFinite(val) && val >= 0 ? val : null;
  };

  if (
    targetSym === activeSym &&
    (!targetExpIso || !activeExpIso || targetExpIso === activeExpIso)
  ) {
    const activeLtp = pickRowLtp(params.activeChain);
    if (activeLtp !== null) {
      return {
        ltp: activeLtp,
        isLiveMatched: true,
        matchedExpiry: activeExpIso || params.expiry,
      };
    }
  }

  if (targetExpIso) {
    const exactKey = `${targetSym}::${targetExpIso}`;
    const exactSnap = params.liveChainsByKey[exactKey];
    if (exactSnap && exactSnap.chain.length > 0) {
      const snapLtp = pickRowLtp(exactSnap.chain);
      if (snapLtp !== null) {
        return {
          ltp: snapLtp,
          isLiveMatched: true,
          matchedExpiry: exactSnap.expiry,
        };
      }
    }
  }

  const latestSnap = params.liveChainsByKey[`${targetSym}::LATEST`];
  if (latestSnap && latestSnap.chain.length > 0 && (!targetExpIso || normalizeExpiryToIso(latestSnap.expiry) === targetExpIso)) {
    const snapLtp = pickRowLtp(latestSnap.chain);
    if (snapLtp !== null) {
      return {
        ltp: snapLtp,
        isLiveMatched: true,
        matchedExpiry: latestSnap.expiry,
      };
    }
  }

  return {
    ltp: params.fallbackPrice,
    isLiveMatched: false,
    matchedExpiry: targetExpIso || params.expiry,
  };
}

function getAtmIvFromChain(spot: number, chain: OptionChainRow[], fallbackIv = 15.0): number {
  if (chain.length === 0) return fallbackIv;
  const atm = getATMStrike(spot, chain);
  const row = chain.find((r) => r.strike === atm);
  if (!row) return fallbackIv;
  const vals = [row.call.iv, row.put.iv].filter((v) => Number.isFinite(v) && v > 0);
  if (vals.length === 0) return fallbackIv;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

function formatSourceLabel(
  feedMode: FeedMode,
  liveStatus: LiveConnectionStatus,
  source?: string
): { label: string; isLive: boolean } {
  if (feedMode !== 'LIVE') {
    return { label: 'MOCK SIM', isLive: false };
  }
  if (source === 'UPSTOX_LIVE') {
    return { label: 'UPSTOX LIVE', isLive: true };
  }
  if (source === 'FREE_PREVIEW' || source === 'YAHOO_NSE_DELAYED' || source === 'BHAVCOPY_EOD') {
    return { label: 'LIVE PREVIEW', isLive: true };
  }
  if (liveStatus === 'CONNECTED') return { label: 'WS LIVE', isLive: true };
  if (liveStatus === 'REST_POLLING') return { label: 'REST LIVE', isLive: true };
  return { label: 'SYNCING', isLive: false };
}

const WATCHLIST_STORAGE_KEY = 'option_chalisa_watchlist_symbols_v1';
const CORE_WATCHLIST_CODES = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'INDIAVIX'];

const INDEX_DISPLAY_NAMES: Record<string, string> = {
  NIFTY: 'NIFTY 50',
  BANKNIFTY: 'NIFTY BANK',
  FINNIFTY: 'NIFTY FIN SERVICE',
  MIDCPNIFTY: 'NIFTY MID SELECT',
  SENSEX: 'BSE SENSEX',
  INDIAVIX: 'INDIA VIX',
};

interface WatchlistViewProps {
  activeSymbol: string;
  spot: number;
  prevClose: number;
  indiaVix: number;
  pcr: number;
  chain: OptionChainRow[];
  instruments: FnoInstrument[];
  liveQuotesBySymbol: Record<string, LiveQuoteSnapshot>;
  feedMode: FeedMode;
  liveStatus: LiveConnectionStatus;
  onRefresh?: () => void;
  onSelectSymbol: (symbol: string) => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  activeSymbol,
  spot,
  prevClose,
  indiaVix,
  pcr,
  chain,
  instruments,
  liveQuotesBySymbol,
  feedMode,
  liveStatus,
  onRefresh,
  onSelectSymbol,
}) => {
  const [trackedCodes, setTrackedCodes] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed
            .map((s) => String(s || '').trim().toUpperCase())
            .filter(Boolean);
          for (const core of CORE_WATCHLIST_CODES) {
            if (!cleaned.includes(core)) cleaned.push(core);
          }
          return cleaned;
        }
      }
    } catch {
      // ignore storage errors
    }
    return [...CORE_WATCHLIST_CODES];
  });
  const [addCode, setAddCode] = useState<string>('RELIANCE');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  useEffect(() => {
    const activeUpper = activeSymbol.trim().toUpperCase();
    if (activeUpper && !trackedCodes.includes(activeUpper)) {
      setTrackedCodes((prev) =>
        prev.includes(activeUpper) ? prev : [...prev, activeUpper]
      );
    }
  }, [activeSymbol, trackedCodes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        WATCHLIST_STORAGE_KEY,
        JSON.stringify(trackedCodes)
      );
    } catch {
      // ignore storage errors
    }
  }, [trackedCodes]);

  const instrumentMap = useMemo(() => {
    const map = new Map<string, FnoInstrument>();
    for (const inst of instruments) {
      map.set(inst.symbol.toUpperCase(), inst);
    }
    return map;
  }, [instruments]);

  const addableOptions = useMemo(
    () =>
      instruments
        .filter((inst) => !trackedCodes.includes(inst.symbol.toUpperCase()))
        .slice(0, 220),
    [instruments, trackedCodes]
  );

  const rows = useMemo(() => {
    const activeUpper = activeSymbol.trim().toUpperCase();
    const activeAtmIv = getAtmIvFromChain(spot, chain, 14.5);

    return trackedCodes.map((code) => {
      const upper = code.toUpperCase();
      const inst = instrumentMap.get(upper);
      const quote = liveQuotesBySymbol[upper];

      if (upper === 'INDIAVIX') {
        const vixLtp = quote?.spot ?? indiaVix;
        const vixPrev = quote?.prevClose ?? (vixLtp > 0 ? Number((vixLtp / 1.015).toFixed(2)) : 14.5);
        const chg = vixLtp - vixPrev;
        const chgPct = vixPrev > 0 ? (chg / vixPrev) * 100 : 0;
        return {
          code: upper,
          name: INDEX_DISPLAY_NAMES[upper] || 'INDIA VIX',
          ltp: vixLtp,
          chg,
          chgPct,
          iv: vixLtp,
          pcr: 0,
          isActive: false,
          isSynced: Boolean(quote),
          source: quote?.source,
          removable: false,
        };
      }

      const isActive = upper === activeUpper;
      const ltp = isActive ? spot : quote?.spot ?? inst?.spot ?? 0;
      const basePrev = isActive
        ? prevClose
        : quote?.prevClose ?? inst?.prevClose ?? ltp;
      const chg = ltp - basePrev;
      const chgPct = basePrev > 0 ? (chg / basePrev) * 100 : 0;
      const rowIv = isActive
        ? activeAtmIv
        : quote?.atmIv ?? inst?.vix ?? 15.0;
      const rowPcr = isActive ? pcr : quote?.pcr ?? 0;

      return {
        code: upper,
        name: INDEX_DISPLAY_NAMES[upper] || inst?.name || `${upper} F&O`,
        ltp,
        chg,
        chgPct,
        iv: rowIv,
        pcr: rowPcr,
        isActive,
        isSynced: isActive ? feedMode === 'LIVE' : Boolean(quote),
        source: isActive ? quote?.source : quote?.source,
        removable: !CORE_WATCHLIST_CODES.includes(upper),
      };
    });
  }, [
    trackedCodes,
    activeSymbol,
    spot,
    prevClose,
    indiaVix,
    pcr,
    chain,
    instrumentMap,
    liveQuotesBySymbol,
    feedMode,
  ]);

  const badge = formatSourceLabel(feedMode, liveStatus);

  const handleAddSymbol = () => {
    const clean = addCode.trim().toUpperCase();
    if (!clean) return;
    setTrackedCodes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  };

  const handleTriggerRefresh = () => {
    if (!onRefresh) return;
    setIsRefreshing(true);
    onRefresh();
    window.setTimeout(() => setIsRefreshing(false), 700);
  };

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Index, VIX &amp; F&amp;O Watchlist
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                badge.isLive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {badge.label}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Synced live with Option Chain spot, PCR, ATM IV &amp; backend index/VIX quotes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {addableOptions.length > 0 && (
            <div className="flex items-center gap-1">
              <select
                aria-label="Add symbol to watchlist"
                value={
                  addableOptions.some((o) => o.symbol === addCode)
                    ? addCode
                    : addableOptions[0].symbol
                }
                onChange={(e) => setAddCode(e.target.value)}
                className="min-h-[40px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-800 sm:min-h-0 sm:px-2 sm:py-1 sm:text-xs"
              >
                {addableOptions.map((inst) => (
                  <option key={inst.symbol} value={inst.symbol}>
                    {inst.symbol}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddSymbol}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Track</span>
              </button>
            </div>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={handleTriggerRefresh}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 sm:min-h-0 sm:px-2.5 sm:py-1"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Sync Quotes</span>
            </button>
          )}
        </div>
      </div>

      <div className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[600px] border-collapse text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-2.5 py-2 text-left font-semibold sm:px-4 sm:py-2.5">Symbol</th>
              <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Spot Price</th>
              <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Change</th>
              <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">ATM IV</th>
              <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">PCR</th>
              <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 font-mono">
            {rows.map((item) => {
              const isPos = item.chg >= 0;
              return (
                <tr
                  key={item.code}
                  className={`hover:bg-slate-50 ${item.isActive ? 'bg-blue-50/35' : ''}`}
                >
                  <td className="px-2.5 py-2.5 font-sans sm:px-4 sm:py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{item.name}</span>
                      {item.isActive && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                          ACTIVE
                        </span>
                      )}
                      {item.isSynced && !item.isActive && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="Live synced quote" />
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">{item.code}</div>
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-semibold text-slate-900 sm:px-4 sm:py-3">
                    {formatNiftyPrice(item.ltp)}
                  </td>
                  <td
                    className={`px-2.5 py-2.5 text-right font-semibold whitespace-nowrap sm:px-4 sm:py-3 ${
                      isPos ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {isPos ? '+' : ''}
                    {item.chg.toFixed(2)} ({isPos ? '+' : ''}
                    {item.chgPct.toFixed(2)}%)
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-slate-700 sm:px-4 sm:py-3">
                    {item.iv.toFixed(2)}%
                  </td>
                  <td className="px-2.5 py-2.5 text-right text-slate-700 sm:px-4 sm:py-3">
                    {item.pcr > 0 ? item.pcr.toFixed(2) : '—'}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-sans sm:px-4 sm:py-3">
                    <div className="inline-flex items-center gap-1.5">
                      {item.code !== 'INDIAVIX' && (
                        <button
                          type="button"
                          onClick={() => onSelectSymbol(item.code)}
                          className="min-h-[36px] rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap sm:min-h-0"
                        >
                          Open Chain
                        </button>
                      )}
                      {item.removable && (
                        <button
                          type="button"
                          onClick={() =>
                            setTrackedCodes((prev) => prev.filter((c) => c !== item.code))
                          }
                          aria-label={`Remove ${item.code} from watchlist`}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:min-h-0 sm:min-w-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

interface PositionsViewProps {
  legs: StrategyLeg[];
  orders?: OrderRecord[];
  tradingMode?: TradingMode;
  activeSymbol: string;
  activeExpiryId: string;
  chain: OptionChainRow[];
  liveChainsByKey: Record<string, LiveChainSnapshot>;
  liveQuotesBySymbol: Record<string, LiveQuoteSnapshot>;
  feedMode: FeedMode;
  liveStatus: LiveConnectionStatus;
  onRefresh?: () => void;
  onGoAnalyse: () => void;
}

export const PositionsView: React.FC<PositionsViewProps> = ({
  legs,
  orders = [],
  tradingMode = 'virtual',
  activeSymbol,
  activeExpiryId,
  chain,
  liveChainsByKey,
  liveQuotesBySymbol,
  feedMode,
  liveStatus,
  onRefresh,
  onGoAnalyse,
}) => {
  const [modeFilter, setModeFilter] = useState<'ALL' | TradingMode>(tradingMode);

  useEffect(() => {
    setModeFilter(tradingMode);
  }, [tradingMode]);

  const activeLegs = useMemo(() => legs.filter((l) => l.enabled), [legs]);

  const enrichedLegs = useMemo(() => {
    let totalMtm = 0;
    const rows = activeLegs.map((leg) => {
      const resolved = resolveLiveContractLtp({
        symbol: leg.symbol,
        expiry: leg.expiry,
        strike: leg.strike,
        type: leg.type,
        fallbackPrice: leg.entryPrice,
        activeSymbol,
        activeExpiryId,
        activeChain: chain,
        liveChainsByKey,
      });
      const qty = leg.lots * getLotSize(leg.symbol);
      const sign = leg.side === 'BUY' ? 1 : -1;
      const mtm = sign * (resolved.ltp - leg.entryPrice) * qty;
      totalMtm += mtm;
      const underlyingSpot =
        leg.symbol.trim().toUpperCase() === activeSymbol.trim().toUpperCase()
          ? undefined
          : liveQuotesBySymbol[leg.symbol.trim().toUpperCase()]?.spot;

      return {
        leg,
        ltp: resolved.ltp,
        isLiveMatched: resolved.isLiveMatched,
        qty,
        mtm,
        underlyingSpot,
      };
    });

    return { rows, totalMtm };
  }, [
    activeLegs,
    activeSymbol,
    activeExpiryId,
    chain,
    liveChainsByKey,
    liveQuotesBySymbol,
  ]);

  const modeOrderSummary = useMemo(() => {
    let virtualPnl = 0;
    let livePnl = 0;
    let virtualCount = 0;
    let liveCount = 0;
    const executedRows = orders
      .filter((ord) => ord.status === 'EXECUTED' || ord.status === 'OPEN')
      .map((ord) => {
        const resolved = resolveLiveContractLtp({
          symbol: ord.symbol,
          expiry: ord.expiry,
          strike: ord.strike,
          type: ord.type,
          fallbackPrice: ord.price,
          activeSymbol,
          activeExpiryId,
          activeChain: chain,
          liveChainsByKey,
        });
        const qty = ord.lots * getLotSize(ord.symbol);
        const sign = ord.side === 'BUY' ? 1 : -1;
        const mtm = sign * (resolved.ltp - ord.price) * qty;
        const ordMode: TradingMode = ord.mode === 'live' ? 'live' : 'virtual';
        if (ordMode === 'live') {
          livePnl += mtm;
          liveCount += 1;
        } else {
          virtualPnl += mtm;
          virtualCount += 1;
        }
        return {
          ord,
          ordMode,
          ltp: resolved.ltp,
          isLiveMatched: resolved.isLiveMatched,
          qty,
          mtm,
        };
      });

    const filteredOrders =
      modeFilter === 'ALL'
        ? executedRows
        : executedRows.filter((r) => r.ordMode === modeFilter);

    return { virtualPnl, livePnl, virtualCount, liveCount, filteredOrders };
  }, [orders, modeFilter, activeSymbol, activeExpiryId, chain, liveChainsByKey]);

  const badge = formatSourceLabel(feedMode, liveStatus);

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Open Positions
            </h2>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                tradingMode === 'live'
                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-blue-50 text-blue-700 border border-blue-200'
              }`}
            >
              {tradingMode} mode
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                badge.isLive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {badge.label}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Separate Virtual (Paper) and Live (Broker) positions with live Option Chain MTM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter positions by mode"
            className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold"
          >
            {(['virtual', 'live', 'ALL'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`min-h-[38px] rounded px-2.5 py-1 transition-colors sm:min-h-0 ${
                  modeFilter === m
                    ? m === 'live'
                      ? 'bg-rose-600 text-white'
                      : m === 'virtual'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'virtual'
                  ? `Virtual (${modeOrderSummary.virtualCount})`
                  : m === 'live'
                  ? `Live (${modeOrderSummary.liveCount})`
                  : 'All'}
              </button>
            ))}
          </div>

          <div className="rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs">
            <span className="text-slate-600">Virtual P&amp;L: </span>
            <span
              className={`font-mono font-bold ${
                modeOrderSummary.virtualPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(modeOrderSummary.virtualPnl, 0)}
            </span>
          </div>

          <div className="rounded-md border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs">
            <span className="text-slate-600">Live P&amp;L: </span>
            <span
              className={`font-mono font-bold ${
                modeOrderSummary.livePnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(modeOrderSummary.livePnl, 0)}
            </span>
          </div>

          {onRefresh && (enrichedLegs.rows.length > 0 || orders.length > 0) && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:min-h-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync LTP</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoAnalyse}
            className="min-h-[40px] rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 sm:min-h-0"
          >
            Analyse Payoff
          </button>
        </div>
      </div>

      {/* Executed Positions filtered by Virtual / Live / All */}
      <div className="border-b border-slate-200">
        <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-[11px] font-semibold text-slate-600">
          <span>
            Executed {modeFilter === 'ALL' ? 'All' : modeFilter.toUpperCase()} Positions (
            {modeOrderSummary.filteredOrders.length})
          </span>
          {enrichedLegs.rows.length > 0 && (
            <span>
              Active Builder Draft MTM:{' '}
              <strong
                className={`font-mono ${
                  enrichedLegs.totalMtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatSignedINR(enrichedLegs.totalMtm, 2)}
              </strong>
            </span>
          )}
        </div>

        {modeOrderSummary.filteredOrders.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            No {modeFilter === 'ALL' ? '' : `${modeFilter.toUpperCase()} `}executed
            positions yet. Execute trades from Strategy Builder to track them here.
          </div>
        ) : (
          <div className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[660px] border-collapse text-xs">
              <thead className="border-y border-slate-200 bg-slate-50/70 text-slate-500">
                <tr>
                  <th className="px-2.5 py-2 text-left font-semibold sm:px-4">Mode</th>
                  <th className="px-2.5 py-2 text-left font-semibold sm:px-4">Contract</th>
                  <th className="px-2.5 py-2 text-center font-semibold sm:px-4">Side</th>
                  <th className="px-2.5 py-2 text-right font-semibold sm:px-4">Qty</th>
                  <th className="px-2.5 py-2 text-right font-semibold sm:px-4">Avg Price</th>
                  <th className="px-2.5 py-2 text-right font-semibold sm:px-4">Live LTP</th>
                  <th className="px-2.5 py-2 text-right font-semibold sm:px-4">Unrealized MTM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 font-mono">
                {modeOrderSummary.filteredOrders.map(
                  ({ ord, ordMode, ltp, isLiveMatched, qty, mtm }) => (
                    <tr key={ord.id} className="hover:bg-slate-50">
                      <td className="px-2.5 py-2 font-sans sm:px-4">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            ordMode === 'live'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {ordMode}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 font-sans sm:px-4">
                        <div className="flex items-center gap-2 font-semibold text-slate-900">
                          <span>
                            {ord.symbol} {ord.strike} {ord.type}
                          </span>
                          {ord.expiry && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                              {ord.expiry}
                            </span>
                          )}
                        </div>
                        {ord.brokerOrderId && (
                          <div className="font-mono text-[10px] text-slate-500">
                            Broker ID: {ord.brokerOrderId}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-center font-sans sm:px-4">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            ord.side === 'BUY'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-orange-50 text-orange-700'
                          }`}
                        >
                          {ord.side}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-700 sm:px-4">
                        {ord.side === 'SELL' ? `-${qty}` : `+${qty}`}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-700 sm:px-4">
                        ₹{ord.price.toFixed(2)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold text-slate-900 sm:px-4">
                        <span>₹{ltp.toFixed(2)}</span>
                        <span
                          className={`ml-1.5 rounded px-1 py-0.5 font-sans text-[9px] font-bold ${
                            isLiveMatched
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isLiveMatched ? 'SYNC' : 'EXEC'}
                        </span>
                      </td>
                      <td
                        className={`px-2.5 py-2 text-right font-bold sm:px-4 ${
                          mtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedINR(mtm, 2)}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Active Strategy Builder Legs Preview */}
      {enrichedLegs.rows.length > 0 && (
        <div className="bg-slate-50/40 px-4 py-2 text-[11px] font-semibold text-slate-600">
          Simulated Builder Legs ({enrichedLegs.rows.length})
        </div>
      )}
      {enrichedLegs.rows.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500">
          No open builder legs. Add legs from the Option Chain to simulate payoff &amp; MTM.
        </div>
      ) : (
        <div className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[600px] border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-2.5 py-2 text-left font-semibold sm:px-4 sm:py-2.5">Contract</th>
                <th className="px-2.5 py-2 text-center font-semibold sm:px-4 sm:py-2.5">Side</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Qty</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Avg Price</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Live LTP</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Unrealized MTM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 font-mono">
              {enrichedLegs.rows.map(
                ({ leg, ltp, isLiveMatched, qty, mtm, underlyingSpot }) => (
                  <tr key={leg.id} className="hover:bg-slate-50">
                    <td className="px-2.5 py-2 font-sans sm:px-4 sm:py-2.5">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <span>
                          {leg.symbol} {leg.strike} {leg.type}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                          {leg.expiry}
                        </span>
                      </div>
                      {underlyingSpot !== undefined && (
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          Spot: {formatNiftyPrice(underlyingSpot)}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-center font-sans sm:px-4 sm:py-2.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                          leg.side === 'BUY'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {leg.side}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 text-right text-slate-700 sm:px-4 sm:py-2.5">
                      {leg.side === 'SELL' ? `-${qty}` : `+${qty}`}
                    </td>
                    <td className="px-2.5 py-2 text-right text-slate-700 sm:px-4 sm:py-2.5">
                      ₹{leg.entryPrice.toFixed(2)}
                    </td>
                    <td className="px-2.5 py-2 text-right font-semibold text-slate-900 sm:px-4 sm:py-2.5">
                      <span>₹{ltp.toFixed(2)}</span>
                      <span
                        className={`ml-1.5 rounded px-1 py-0.5 font-sans text-[9px] font-bold ${
                          isLiveMatched
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {isLiveMatched ? 'SYNC' : 'ENTRY'}
                      </span>
                    </td>
                    <td
                      className={`px-2.5 py-2 text-right font-bold sm:px-4 sm:py-2.5 ${
                        mtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatSignedINR(mtm, 2)}
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

interface OrdersViewProps {
  orders: OrderRecord[];
  tradingMode?: TradingMode;
  activeSymbol: string;
  activeExpiryId: string;
  chain: OptionChainRow[];
  liveChainsByKey: Record<string, LiveChainSnapshot>;
  feedMode: FeedMode;
  liveStatus: LiveConnectionStatus;
  onRefresh?: () => void;
  onClearOrders: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  tradingMode = 'virtual',
  activeSymbol,
  activeExpiryId,
  chain,
  liveChainsByKey,
  feedMode,
  liveStatus,
  onRefresh,
  onClearOrders,
}) => {
  const [modeFilter, setModeFilter] = useState<'ALL' | TradingMode>(tradingMode);

  useEffect(() => {
    setModeFilter(tradingMode);
  }, [tradingMode]);

  const enrichedOrders = useMemo(() => {
    let virtualMtm = 0;
    let liveMtm = 0;
    let virtualCount = 0;
    let liveCount = 0;
    const rows = orders.map((ord) => {
      const resolved = resolveLiveContractLtp({
        symbol: ord.symbol,
        expiry: ord.expiry,
        strike: ord.strike,
        type: ord.type,
        fallbackPrice: ord.price,
        activeSymbol,
        activeExpiryId,
        activeChain: chain,
        liveChainsByKey,
      });
      const qty = ord.lots * getLotSize(ord.symbol);
      const sign = ord.side === 'BUY' ? 1 : -1;
      const ordMode: TradingMode = ord.mode === 'live' ? 'live' : 'virtual';
      const isFilled = ord.status === 'EXECUTED' || ord.status === 'OPEN';
      const mtm = isFilled ? sign * (resolved.ltp - ord.price) * qty : 0;
      if (ordMode === 'live') {
        liveCount += 1;
        if (isFilled) liveMtm += mtm;
      } else {
        virtualCount += 1;
        if (isFilled) virtualMtm += mtm;
      }

      return {
        ord,
        ordMode,
        liveLtp: resolved.ltp,
        isLiveMatched: resolved.isLiveMatched,
        qty,
        mtm,
      };
    });

    const filteredRows =
      modeFilter === 'ALL' ? rows : rows.filter((r) => r.ordMode === modeFilter);

    return { filteredRows, virtualMtm, liveMtm, virtualCount, liveCount };
  }, [orders, modeFilter, activeSymbol, activeExpiryId, chain, liveChainsByKey]);

  const badge = formatSourceLabel(feedMode, liveStatus);

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Session Order Book
            </h2>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                tradingMode === 'live'
                  ? 'bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-blue-50 text-blue-700 border border-blue-200'
              }`}
            >
              {tradingMode} mode
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                badge.isLive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {badge.label}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Separate Virtual (paper) and Live (broker API) orders with real-time LTP &amp; MTM tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter orders by mode"
            className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold"
          >
            {(['virtual', 'live', 'ALL'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`min-h-[38px] rounded px-2.5 py-1 transition-colors sm:min-h-0 ${
                  modeFilter === m
                    ? m === 'live'
                      ? 'bg-rose-600 text-white'
                      : m === 'virtual'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'virtual'
                  ? `Virtual (${enrichedOrders.virtualCount})`
                  : m === 'live'
                  ? `Live (${enrichedOrders.liveCount})`
                  : 'All'}
              </button>
            ))}
          </div>

          <div className="rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs">
            <span className="text-slate-600">Virtual P&amp;L: </span>
            <span
              className={`font-mono font-bold ${
                enrichedOrders.virtualMtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(enrichedOrders.virtualMtm, 0)}
            </span>
          </div>

          <div className="rounded-md border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs">
            <span className="text-slate-600">Live P&amp;L: </span>
            <span
              className={`font-mono font-bold ${
                enrichedOrders.liveMtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(enrichedOrders.liveMtm, 0)}
            </span>
          </div>

          {onRefresh && orders.length > 0 && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:min-h-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync LTP</span>
            </button>
          )}
          {orders.length > 0 && (
            <button
              type="button"
              onClick={onClearOrders}
              className="inline-flex min-h-[40px] items-center px-2 text-xs font-semibold text-rose-600 hover:underline sm:min-h-0 sm:px-0"
            >
              Clear Log
            </button>
          )}
        </div>
      </div>

      {enrichedOrders.filteredRows.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No {modeFilter === 'ALL' ? '' : `${modeFilter.toUpperCase()} `}orders logged in
          this session yet.
        </div>
      ) : (
        <div className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[780px] border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-2.5 py-2 text-left font-semibold sm:px-4 sm:py-2.5">Time</th>
                <th className="px-2.5 py-2 text-left font-semibold sm:px-4 sm:py-2.5">Mode</th>
                <th className="px-2.5 py-2 text-left font-semibold sm:px-4 sm:py-2.5">Instrument</th>
                <th className="px-2.5 py-2 text-center font-semibold sm:px-4 sm:py-2.5">Side</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Lots (Qty)</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Exec Price</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Live LTP</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Live MTM</th>
                <th className="px-2.5 py-2 text-right font-semibold sm:px-4 sm:py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 font-mono">
              {enrichedOrders.filteredRows.map(
                ({ ord, ordMode, liveLtp, isLiveMatched, qty, mtm }) => {
                  const statusTone =
                    ord.status === 'REJECTED' || ord.status === 'FAILED'
                      ? 'text-rose-600'
                      : ord.status === 'PENDING'
                      ? 'text-amber-600'
                      : 'text-emerald-600';
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50">
                      <td className="px-2.5 py-2 text-slate-500 sm:px-4 sm:py-2.5">{ord.timestamp}</td>
                      <td className="px-2.5 py-2 font-sans sm:px-4 sm:py-2.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            ordMode === 'live'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {ordMode}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 font-sans font-semibold text-slate-900 sm:px-4 sm:py-2.5">
                        <div>
                          <span>
                            {ord.symbol} {ord.strike} {ord.type}
                          </span>
                          {ord.expiry && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                              {ord.expiry}
                            </span>
                          )}
                        </div>
                        {ord.brokerOrderId && (
                          <div className="font-mono text-[10px] font-normal text-slate-500">
                            ID: {ord.brokerOrderId}
                          </div>
                        )}
                        {ord.errorMessage && (
                          <div className="text-[10px] font-normal text-rose-600">
                            {ord.errorMessage}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-center font-sans sm:px-4 sm:py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            ord.side === 'BUY'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-orange-50 text-orange-700'
                          }`}
                        >
                          {ord.side}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-700 sm:px-4 sm:py-2.5">
                        {ord.lots}L ({qty})
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-700 sm:px-4 sm:py-2.5">
                        ₹{ord.price.toFixed(2)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold text-slate-900 sm:px-4 sm:py-2.5">
                        <span>₹{liveLtp.toFixed(2)}</span>
                        <span
                          className={`ml-1.5 rounded px-1 py-0.5 font-sans text-[9px] font-bold ${
                            isLiveMatched
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isLiveMatched ? 'SYNC' : 'EXEC'}
                        </span>
                      </td>
                      <td
                        className={`px-2.5 py-2 text-right font-bold sm:px-4 sm:py-2.5 ${
                          mtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedINR(mtm, 2)}
                      </td>
                      <td className={`px-2.5 py-2 text-right font-sans font-semibold sm:px-4 sm:py-2.5 ${statusTone}`}>
                        {ord.status}
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
