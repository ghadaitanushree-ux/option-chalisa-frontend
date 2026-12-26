import React, { useEffect, useMemo, useRef } from 'react';
import {
  BarChart2,
  ChevronLeft,
  ChevronRight,
  LineChart,
  Link2,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import {
  ChainViewMode,
  HighlightedStrikeTarget,
  OptionChainRow,
  OptionType,
  StrategyLeg,
  TradeSide,
} from '../types/options';
import { getLotSize } from '../utils/strategyMath';

interface OptionChainTableProps {
  symbol: string;
  selectedExpiryId: string;
  chain: OptionChainRow[];
  atmStrike: number;
  spot: number;
  legs: StrategyLeg[];
  chainViewMode: ChainViewMode;
  showOIBars: boolean;
  showIVColumn: boolean;
  perLot: boolean;
  strikeSearch: string;
  highlightedStrike?: HighlightedStrikeTarget | null;
  onAddLeg: (side: TradeSide, type: OptionType, strike: number, ltp: number) => void;
  onInspectStrikeChart: (strike: number, type: OptionType) => void;
  upstoxConnected?: boolean;
  isConnectingUpstox?: boolean;
  onConnectUpstox?: () => void;
}

export const OptionChainTable: React.FC<OptionChainTableProps> = ({
  symbol,
  selectedExpiryId,
  chain,
  atmStrike,
  spot,
  legs,
  chainViewMode,
  showOIBars,
  showIVColumn,
  perLot,
  strikeSearch,
  highlightedStrike = null,
  onAddLeg,
  onInspectStrikeChart,
  upstoxConnected = true,
  isConnectingUpstox = false,
  onConnectUpstox,
}) => {
  const atmRowRef = useRef<HTMLTableRowElement | null>(null);
  const highlightedRowRef = useRef<HTMLTableRowElement | null>(null);
  const lastAutoScrollKeyRef = useRef<string>('');
  const lastHighlightNonceRef = useRef<number>(0);

  useEffect(() => {
    if (
      !highlightedStrike ||
      highlightedStrike.symbol !== symbol ||
      highlightedStrike.nonce === lastHighlightNonceRef.current
    ) {
      return;
    }
    const exists = chain.some((r) => r.strike === highlightedStrike.strike);
    if (!exists) return;

    lastHighlightNonceRef.current = highlightedStrike.nonce;
    const id = window.requestAnimationFrame(() => {
      highlightedRowRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
    return () => window.cancelAnimationFrame(id);
  }, [highlightedStrike, symbol, chain]);

  useEffect(() => {
    if (chain.length === 0 || strikeSearch.trim()) return;
    if (highlightedStrike && highlightedStrike.symbol === symbol) return;
    const key = `${symbol}::${selectedExpiryId}::${atmStrike}::${chain.length}`;
    if (lastAutoScrollKeyRef.current === key) return;
    lastAutoScrollKeyRef.current = key;

    const id = window.requestAnimationFrame(() => {
      atmRowRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
    return () => window.cancelAnimationFrame(id);
  }, [symbol, selectedExpiryId, atmStrike, chain.length, strikeSearch, highlightedStrike]);

  const visibleRows = useMemo(() => {
    const trimmed = strikeSearch.trim();
    if (!trimmed) return chain;
    return chain.filter((row) => String(row.strike).includes(trimmed));
  }, [chain, strikeSearch]);

  const maxOI = useMemo(() => {
    let max = 1;
    for (const row of visibleRows) {
      if (row.call.oi > max) max = row.call.oi;
      if (row.put.oi > max) max = row.put.oi;
    }
    return max;
  }, [visibleRows]);

  const legLookup = useMemo(() => {
    const map = new Map<string, { buyLots: number; sellLots: number }>();
    for (const leg of legs) {
      if (!leg.enabled) continue;
      if (leg.symbol !== symbol || leg.expiry !== selectedExpiryId) continue;
      const key = `${leg.strike}-${leg.type}`;
      const existing = map.get(key) || { buyLots: 0, sellLots: 0 };
      if (leg.side === 'BUY') existing.buyLots += leg.lots;
      else existing.sellLots += leg.lots;
      map.set(key, existing);
    }
    return map;
  }, [legs, symbol, selectedExpiryId]);

  const lotSize = getLotSize(symbol);

  const formatDisplayOI = (oi: number) => {
    if (perLot) {
      return Math.round(oi / lotSize).toLocaleString('en-IN');
    }
    return oi.toLocaleString('en-IN');
  };

  const formatLakh = (oi: number) => {
    if (perLot) {
      return `${(oi / lotSize / 1000).toFixed(2)}k`;
    }
    return (oi / 100000).toFixed(2);
  };

  const showOI = chainViewMode === 'LTP' || chainViewMode === 'ALL';
  const showGreeks = chainViewMode === 'GREEKS' || chainViewMode === 'ALL';
  const showIV = showIVColumn || chainViewMode === 'GREEKS' || chainViewMode === 'ALL';

  // Count left/right columns for CALLS / PUTS colspan
  const sideColCount =
    1 + // LTP
    (showIV ? 1 : 0) +
    (showOI ? 3 : 0) + // OI Chg%, OI-lakh, Call/Put OI
    (showGreeks ? 2 : 0); // Delta, Theta

  return (
    <section
      aria-label="NIFTY 50 Option Chain"
      className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
    >
      {!upstoxConnected && onConnectUpstox && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-3.5 py-2 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
            />
            <span>
              <strong className="font-semibold text-slate-900">Free Preview Mode</strong>
              {' — '}
              Connect Upstox for Real-Time Tick &amp; Live Option Chain.
            </span>
          </div>
          <button
            type="button"
            onClick={onConnectUpstox}
            disabled={isConnectingUpstox}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-70 whitespace-nowrap sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-[11px]"
          >
            {isConnectingUpstox ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Link2 className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{isConnectingUpstox ? 'Connecting...' : 'Connect Upstox'}</span>
          </button>
        </div>
      )}
      <div className="-mx-2 max-h-[calc(100dvh-230px)] min-h-[420px] overflow-x-auto overflow-y-auto px-2 sm:mx-0 sm:min-h-[480px] sm:px-0">
        <table className="w-full min-w-[760px] border-collapse text-[11px] sm:min-w-[920px] sm:text-xs">
          <thead className="sticky top-0 z-20 bg-slate-50 text-[11px] font-semibold text-slate-600">
            {/* Top Group Header: CALLS | STRIKE | PUTS */}
            <tr className="border-b border-slate-200 bg-slate-100/90">
              <th
                colSpan={sideColCount}
                className="border-r border-slate-200 py-2 text-center text-xs font-bold tracking-wider text-slate-700"
              >
                CALLS
              </th>
              <th className="bg-slate-200/70 px-3 py-2 text-center text-xs font-bold tracking-wider text-slate-800">
                STRIKE
              </th>
              <th
                colSpan={sideColCount}
                className="border-l border-slate-200 py-2 text-center text-xs font-bold tracking-wider text-slate-700"
              >
                PUTS
              </th>
            </tr>

            {/* Column Titles */}
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
              {showOI && (
                <>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2.5 sm:py-2">OI Chg%</th>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2.5 sm:py-2">
                    {perLot ? 'Lots-k' : 'OI-lakh'}
                  </th>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-3 sm:py-2">Call OI</th>
                </>
              )}
              {showGreeks && (
                <>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2 sm:py-2">Theta</th>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2 sm:py-2">Delta</th>
                </>
              )}
              <th className="px-1.5 py-1.5 text-right font-semibold sm:px-3 sm:py-2">LTP</th>
              {showIV && (
                <th className="border-r border-slate-200 px-1.5 py-1.5 text-center font-semibold sm:px-2.5 sm:py-2">
                  <span className="inline-flex items-center gap-1">
                    <span>IV</span>
                    <TrendingUp className="h-3 w-3 text-blue-600" aria-hidden="true" />
                  </span>
                </th>
              )}

              {/* Middle Strike Header */}
              <th className="bg-slate-100 px-2 py-1.5 text-center font-bold text-slate-800 sm:px-3 sm:py-2">
                <button
                  type="button"
                  onClick={() =>
                    atmRowRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    })
                  }
                  title="Scroll to ATM Strike"
                  className="inline-flex items-center gap-1 hover:text-blue-600"
                >
                  <ChevronLeft className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  <span>Strike</span>
                  <ChevronRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                </button>
              </th>

              {/* Puts Headers */}
              {showIV && (
                <th className="border-l border-slate-200 px-1.5 py-1.5 text-center font-semibold sm:px-2.5 sm:py-2">
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="h-3 w-3 text-blue-600" aria-hidden="true" />
                    <span>IV</span>
                  </span>
                </th>
              )}
              <th className="px-1.5 py-1.5 text-left font-semibold sm:px-3 sm:py-2">LTP</th>
              {showGreeks && (
                <>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2 sm:py-2">Delta</th>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2 sm:py-2">Theta</th>
                </>
              )}
              {showOI && (
                <>
                  <th className="px-1.5 py-1.5 text-left font-semibold sm:px-3 sm:py-2">Put OI</th>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2.5 sm:py-2">
                    {perLot ? 'Lots-k' : 'OI-lakh'}
                  </th>
                  <th className="px-1.5 py-1.5 text-right font-semibold sm:px-2.5 sm:py-2">OI Chg%</th>
                </>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 font-mono">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={sideColCount * 2 + 1}
                  className="py-12 text-center font-sans text-sm text-slate-500"
                >
                  {strikeSearch.trim()
                    ? `No strikes match "${strikeSearch}".`
                    : `No option chain rows available for ${symbol} (${selectedExpiryId}).`}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const isATM = row.strike === atmStrike;
                const isRowHighlighted =
                  Boolean(highlightedStrike) &&
                  highlightedStrike?.symbol === symbol &&
                  highlightedStrike?.strike === row.strike;
                const isEditHighlighted =
                  isRowHighlighted && highlightedStrike?.reason === 'EDIT';
                const isAlertHighlighted = isRowHighlighted && !isEditHighlighted;
                const isCallITM = row.strike < spot;
                const isPutITM = row.strike > spot;

                const callOIBarPct = Math.min((row.call.oi / maxOI) * 100, 100);
                const putOIBarPct = Math.min((row.put.oi / maxOI) * 100, 100);

                const callPos = legLookup.get(`${row.strike}-CE`);
                const putPos = legLookup.get(`${row.strike}-PE`);
                const hasBuyCall = Boolean(callPos && callPos.buyLots > 0);
                const hasSellCall = Boolean(callPos && callPos.sellLots > 0);
                const hasBuyPut = Boolean(putPos && putPos.buyLots > 0);
                const hasSellPut = Boolean(putPos && putPos.sellLots > 0);

                const callBg =
                  isRowHighlighted && highlightedStrike?.optionType === 'CE'
                    ? isEditHighlighted
                      ? 'bg-blue-50/90'
                      : 'bg-rose-50/90'
                    : isATM
                    ? 'bg-amber-50/90'
                    : isCallITM
                    ? 'bg-[#FEFCE8]'
                    : 'bg-white';

                const putBg =
                  isRowHighlighted && highlightedStrike?.optionType === 'PE'
                    ? isEditHighlighted
                      ? 'bg-blue-50/90'
                      : 'bg-rose-50/90'
                    : isATM
                    ? 'bg-amber-50/90'
                    : isPutITM
                    ? 'bg-[#FEFCE8]'
                    : 'bg-white';

                return (
                  <tr
                    key={row.strike}
                    ref={(el) => {
                      if (isATM) atmRowRef.current = el;
                      if (isRowHighlighted) highlightedRowRef.current = el;
                    }}
                    className={`group transition-colors ${
                      isEditHighlighted
                        ? 'ring-2 ring-inset ring-blue-500 bg-blue-50/40'
                        : isAlertHighlighted
                        ? 'ring-2 ring-inset ring-rose-500 bg-rose-50/50'
                        : isATM
                        ? 'ring-1 ring-inset ring-amber-300'
                        : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {/* CALLS: OI Chg%, OI-lakh, Call OI */}
                    {showOI && (
                      <>
                        <td
                          className={`px-1.5 py-1.5 text-right sm:px-2.5 sm:py-2 ${callBg} ${
                            row.call.oiChangePct > 0
                              ? 'text-emerald-600'
                              : row.call.oiChangePct < 0
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          <span
                            className={
                              row.call.oiChangePct > 15
                                ? 'rounded bg-emerald-50 px-1 py-0.5 font-semibold'
                                : row.call.oiChangePct < -15
                                ? 'rounded bg-rose-50 px-1 py-0.5 font-semibold'
                                : ''
                            }
                          >
                            {row.call.oiChangePct > 0 ? '+' : ''}
                            {row.call.oiChangePct.toFixed(1)}%
                          </span>
                        </td>
                        <td className={`px-1.5 py-1.5 text-right text-slate-700 sm:px-2.5 sm:py-2 ${callBg}`}>
                          {formatLakh(row.call.oi)}
                        </td>
                        <td className={`relative px-1.5 py-1.5 text-right sm:px-3 sm:py-2 ${callBg}`}>
                          {showOIBars && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-1 right-0 bg-emerald-500/18 transition-all duration-150"
                              style={{ width: `${callOIBarPct}%` }}
                            />
                          )}
                          <span className="relative z-10 text-slate-800">
                            {formatDisplayOI(row.call.oi)}
                          </span>
                        </td>
                      </>
                    )}

                    {/* CALLS: Theta, Delta */}
                    {showGreeks && (
                      <>
                        <td className={`px-1.5 py-1.5 text-right text-slate-600 sm:px-2 sm:py-2 ${callBg}`}>
                          {row.call.theta.toFixed(1)}
                        </td>
                        <td className={`px-1.5 py-1.5 text-right text-slate-700 sm:px-2 sm:py-2 ${callBg}`}>
                          {row.call.delta.toFixed(2)}
                        </td>
                      </>
                    )}

                    {/* CALLS: LTP + Hover Action Buttons (B, S, Graph) */}
                    <td className={`relative px-1.5 py-1.5 text-right sm:px-3 ${callBg}`}>
                      <div className="flex items-center justify-end gap-2">
                        {/* Hover Actions + Persistent Active Basket B/S Buttons */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-pressed={hasBuyCall}
                            title={
                              hasBuyCall
                                ? `Remove Buy ${row.strike} CE leg`
                                : hasSellCall
                                ? `Switch ${row.strike} CE from Sell to Buy`
                                : `Buy ${row.strike} CE`
                            }
                            onClick={() => onAddLeg('BUY', 'CE', row.strike, row.call.ltp)}
                            className={`h-6 min-w-[24px] rounded px-1.5 font-sans text-[10px] font-bold shadow-xs transition-all sm:h-5 sm:min-w-[20px] ${
                              hasBuyCall
                                ? 'opacity-100 bg-blue-600 text-white ring-2 ring-blue-300 hover:bg-blue-700'
                                : hasSellCall
                                ? 'opacity-90 md:opacity-85 md:group-hover:opacity-100 border border-blue-300 bg-white text-blue-700 hover:border-blue-600 hover:bg-blue-600 hover:text-white'
                                : 'opacity-95 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            {hasBuyCall ? `B·${callPos!.buyLots}` : 'B'}
                          </button>
                          <button
                            type="button"
                            aria-pressed={hasSellCall}
                            title={
                              hasSellCall
                                ? `Remove Sell ${row.strike} CE leg`
                                : hasBuyCall
                                ? `Switch ${row.strike} CE from Buy to Sell`
                                : `Sell ${row.strike} CE`
                            }
                            onClick={() => onAddLeg('SELL', 'CE', row.strike, row.call.ltp)}
                            className={`h-6 min-w-[24px] rounded px-1.5 font-sans text-[10px] font-bold shadow-xs transition-all sm:h-5 sm:min-w-[20px] ${
                              hasSellCall
                                ? 'opacity-100 bg-orange-500 text-white ring-2 ring-orange-300 hover:bg-orange-600'
                                : hasBuyCall
                                ? 'opacity-90 md:opacity-85 md:group-hover:opacity-100 border border-orange-300 bg-white text-orange-700 hover:border-orange-500 hover:bg-orange-500 hover:text-white'
                                : 'opacity-95 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 bg-orange-500 text-white hover:bg-orange-600'
                            }`}
                          >
                            {hasSellCall ? `S·${callPos!.sellLots}` : 'S'}
                          </button>
                          <button
                            type="button"
                            title={`Live Chart ${row.strike} CE`}
                            onClick={() => onInspectStrikeChart(row.strike, 'CE')}
                            className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 opacity-95 transition-opacity hover:border-blue-500 hover:text-blue-600 sm:h-5 sm:w-5 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                          >
                            <LineChart className="h-3 w-3" />
                          </button>
                        </div>

                        {callPos && (callPos.buyLots > 0 || callPos.sellLots > 0) && (
                          <span className="font-sans text-[10px] font-bold">
                            {callPos.buyLots > 0 && (
                              <span className="mr-0.5 rounded bg-blue-100 px-1 py-0.5 text-blue-700">
                                +{callPos.buyLots}B
                              </span>
                            )}
                            {callPos.sellLots > 0 && (
                              <span className="rounded bg-orange-100 px-1 py-0.5 text-orange-700">
                                -{callPos.sellLots}S
                              </span>
                            )}
                          </span>
                        )}

                        <div className="text-right">
                          <div className="font-semibold text-slate-900">
                            {row.call.ltp.toFixed(2)}
                          </div>
                          <div
                            className={`text-[10px] ${
                              row.call.ltpChangePct >= 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {row.call.ltpChangePct >= 0 ? '+' : ''}
                            {row.call.ltpChangePct.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* CALLS: IV */}
                    {showIV && (
                      <td
                        className={`border-r border-slate-200 px-1.5 py-1.5 text-center text-slate-700 sm:px-2.5 sm:py-2 ${callBg}`}
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>{row.call.iv.toFixed(1)}</span>
                          <BarChart2
                            className="h-3 w-3 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </div>
                      </td>
                    )}

                    {/* MIDDLE: STRIKE (Highlighted with arrows on ATM) */}
                    <td
                      className={`px-2 py-1.5 text-center font-bold sm:px-3 sm:py-2 ${
                        isATM
                          ? 'bg-amber-200/80 text-slate-950'
                          : 'bg-slate-100/90 text-slate-800'
                      }`}
                    >
                      <div className="inline-flex items-center justify-center gap-1">
                        {isATM && (
                          <ChevronRight
                            className="h-3.5 w-3.5 text-amber-700"
                            aria-hidden="true"
                          />
                        )}
                        <span>{row.strike}</span>
                        {isATM && (
                          <ChevronLeft
                            className="h-3.5 w-3.5 text-amber-700"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </td>

                    {/* PUTS: IV */}
                    {showIV && (
                      <td
                        className={`border-l border-slate-200 px-1.5 py-1.5 text-center text-slate-700 sm:px-2.5 sm:py-2 ${putBg}`}
                      >
                        <div className="inline-flex items-center gap-1">
                          <span>{row.put.iv.toFixed(1)}</span>
                          <BarChart2
                            className="h-3 w-3 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </div>
                      </td>
                    )}

                    {/* PUTS: LTP + Hover Action Buttons (B, S, Graph) */}
                    <td className={`relative px-1.5 py-1.5 text-left sm:px-3 ${putBg}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {row.put.ltp.toFixed(2)}
                          </div>
                          <div
                            className={`text-[10px] ${
                              row.put.ltpChangePct >= 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {row.put.ltpChangePct >= 0 ? '+' : ''}
                            {row.put.ltpChangePct.toFixed(1)}%
                          </div>
                        </div>

                        {putPos && (putPos.buyLots > 0 || putPos.sellLots > 0) && (
                          <span className="font-sans text-[10px] font-bold">
                            {putPos.buyLots > 0 && (
                              <span className="mr-0.5 rounded bg-blue-100 px-1 py-0.5 text-blue-700">
                                +{putPos.buyLots}B
                              </span>
                            )}
                            {putPos.sellLots > 0 && (
                              <span className="rounded bg-orange-100 px-1 py-0.5 text-orange-700">
                                -{putPos.sellLots}S
                              </span>
                            )}
                          </span>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-pressed={hasBuyPut}
                            title={
                              hasBuyPut
                                ? `Remove Buy ${row.strike} PE leg`
                                : hasSellPut
                                ? `Switch ${row.strike} PE from Sell to Buy`
                                : `Buy ${row.strike} PE`
                            }
                            onClick={() => onAddLeg('BUY', 'PE', row.strike, row.put.ltp)}
                            className={`h-6 min-w-[24px] rounded px-1.5 font-sans text-[10px] font-bold shadow-xs transition-all sm:h-5 sm:min-w-[20px] ${
                              hasBuyPut
                                ? 'opacity-100 bg-blue-600 text-white ring-2 ring-blue-300 hover:bg-blue-700'
                                : hasSellPut
                                ? 'opacity-90 md:opacity-85 md:group-hover:opacity-100 border border-blue-300 bg-white text-blue-700 hover:border-blue-600 hover:bg-blue-600 hover:text-white'
                                : 'opacity-95 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            {hasBuyPut ? `B·${putPos!.buyLots}` : 'B'}
                          </button>
                          <button
                            type="button"
                            aria-pressed={hasSellPut}
                            title={
                              hasSellPut
                                ? `Remove Sell ${row.strike} PE leg`
                                : hasBuyPut
                                ? `Switch ${row.strike} PE from Buy to Sell`
                                : `Sell ${row.strike} PE`
                            }
                            onClick={() => onAddLeg('SELL', 'PE', row.strike, row.put.ltp)}
                            className={`h-6 min-w-[24px] rounded px-1.5 font-sans text-[10px] font-bold shadow-xs transition-all sm:h-5 sm:min-w-[20px] ${
                              hasSellPut
                                ? 'opacity-100 bg-orange-500 text-white ring-2 ring-orange-300 hover:bg-orange-600'
                                : hasBuyPut
                                ? 'opacity-90 md:opacity-85 md:group-hover:opacity-100 border border-orange-300 bg-white text-orange-700 hover:border-orange-500 hover:bg-orange-500 hover:text-white'
                                : 'opacity-95 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 bg-orange-500 text-white hover:bg-orange-600'
                            }`}
                          >
                            {hasSellPut ? `S·${putPos!.sellLots}` : 'S'}
                          </button>
                          <button
                            type="button"
                            title={`Live Chart ${row.strike} PE`}
                            onClick={() => onInspectStrikeChart(row.strike, 'PE')}
                            className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 opacity-95 transition-opacity hover:border-blue-500 hover:text-blue-600 sm:h-5 sm:w-5 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                          >
                            <LineChart className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* PUTS: Delta, Theta */}
                    {showGreeks && (
                      <>
                        <td className={`px-1.5 py-1.5 text-right text-slate-700 sm:px-2 sm:py-2 ${putBg}`}>
                          {row.put.delta.toFixed(2)}
                        </td>
                        <td className={`px-1.5 py-1.5 text-right text-slate-600 sm:px-2 sm:py-2 ${putBg}`}>
                          {row.put.theta.toFixed(1)}
                        </td>
                      </>
                    )}

                    {/* PUTS: Put OI, OI-lakh, OI Chg% */}
                    {showOI && (
                      <>
                        <td className={`relative px-1.5 py-1.5 text-left sm:px-3 sm:py-2 ${putBg}`}>
                          {showOIBars && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-1 left-0 bg-rose-500/18 transition-all duration-150"
                              style={{ width: `${putOIBarPct}%` }}
                            />
                          )}
                          <span className="relative z-10 text-slate-800">
                            {formatDisplayOI(row.put.oi)}
                          </span>
                        </td>
                        <td className={`px-1.5 py-1.5 text-right text-slate-700 sm:px-2.5 sm:py-2 ${putBg}`}>
                          {formatLakh(row.put.oi)}
                        </td>
                        <td
                          className={`px-1.5 py-1.5 text-right sm:px-2.5 sm:py-2 ${putBg} ${
                            row.put.oiChangePct > 0
                              ? 'text-emerald-600'
                              : row.put.oiChangePct < 0
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          <span
                            className={
                              row.put.oiChangePct > 15
                                ? 'rounded bg-emerald-50 px-1 py-0.5 font-semibold'
                                : row.put.oiChangePct < -15
                                ? 'rounded bg-rose-50 px-1 py-0.5 font-semibold'
                                : ''
                            }
                          >
                            {row.put.oiChangePct > 0 ? '+' : ''}
                            {row.put.oiChangePct.toFixed(1)}%
                          </span>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
