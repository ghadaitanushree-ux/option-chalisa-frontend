import React from 'react';
import {
  OptionChainRow,
  OrderRecord,
  StrategyLeg,
} from '../types/options';
import { getLotSize } from '../utils/strategyMath';
import { formatNiftyPrice, formatSignedINR } from '../utils/formatters';

interface WatchlistViewProps {
  onSelectSymbol: (symbol: string) => void;
}

const WATCHLIST_ROWS = [
  { symbol: 'NIFTY 50', code: 'NIFTY', ltp: 25349.65, chg: -451.52, chgPct: -1.75, iv: 14.2, pcr: 0.89 },
  { symbol: 'NIFTY BANK', code: 'BANKNIFTY', ltp: 52180.40, chg: -784.15, chgPct: -1.48, iv: 16.4, pcr: 0.94 },
  { symbol: 'NIFTY FIN SERVICE', code: 'FINNIFTY', ltp: 23890.10, chg: -312.60, chgPct: -1.29, iv: 15.1, pcr: 0.91 },
  { symbol: 'NIFTY MID SELECT', code: 'MIDCPNIFTY', ltp: 12645.75, chg: -198.40, chgPct: -1.54, iv: 17.8, pcr: 0.86 },
  { symbol: 'INDIA VIX', code: 'INDIAVIX', ltp: 14.82, chg: 0.94, chgPct: 6.77, iv: 14.82, pcr: 0 },
];

export const WatchlistView: React.FC<WatchlistViewProps> = ({ onSelectSymbol }) => {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Index &amp; Volatility Watchlist
          </h2>
          <p className="text-xs text-slate-500">
            Click any index to inspect its option chain.
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold">Index</th>
              <th className="px-4 py-2.5 text-right font-semibold">Spot Price</th>
              <th className="px-4 py-2.5 text-right font-semibold">Change</th>
              <th className="px-4 py-2.5 text-right font-semibold">ATM IV</th>
              <th className="px-4 py-2.5 text-right font-semibold">PCR</th>
              <th className="px-4 py-2.5 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 font-mono">
            {WATCHLIST_ROWS.map((item) => {
              const isPos = item.chg >= 0;
              return (
                <tr key={item.code} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-sans">
                    <div className="font-semibold text-slate-900">{item.symbol}</div>
                    <div className="text-[11px] text-slate-500">{item.code}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    {formatNiftyPrice(item.ltp)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      isPos ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {isPos ? '+' : ''}
                    {item.chg.toFixed(2)} ({isPos ? '+' : ''}
                    {item.chgPct.toFixed(2)}%)
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {item.iv.toFixed(2)}%
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {item.pcr > 0 ? item.pcr.toFixed(2) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-sans">
                    {item.code !== 'INDIAVIX' && (
                      <button
                        type="button"
                        onClick={() => onSelectSymbol(item.code)}
                        className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Open Chain
                      </button>
                    )}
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
  chain: OptionChainRow[];
  onGoAnalyse: () => void;
}

export const PositionsView: React.FC<PositionsViewProps> = ({
  legs,
  chain,
  onGoAnalyse,
}) => {
  const activeLegs = legs.filter((l) => l.enabled);

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Simulated Open Positions
          </h2>
          <p className="text-xs text-slate-500">
            Synchronized with your active Strategy Builder legs.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoAnalyse}
          className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Analyse Payoff
        </button>
      </div>

      {activeLegs.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No open positions. Add legs from the Option Chain to track live MTM.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Contract</th>
                <th className="px-4 py-2.5 text-center font-semibold">Side</th>
                <th className="px-4 py-2.5 text-right font-semibold">Qty</th>
                <th className="px-4 py-2.5 text-right font-semibold">Avg Price</th>
                <th className="px-4 py-2.5 text-right font-semibold">LTP</th>
                <th className="px-4 py-2.5 text-right font-semibold">Unrealized MTM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 font-mono">
              {activeLegs.map((leg) => {
                const row = chain.find((r) => r.strike === leg.strike);
                const ltp = row
                  ? leg.type === 'CE'
                    ? row.call.ltp
                    : row.put.ltp
                  : leg.entryPrice;
                const qty = leg.lots * getLotSize(leg.symbol);
                const sign = leg.side === 'BUY' ? 1 : -1;
                const mtm = sign * (ltp - leg.entryPrice) * qty;

                return (
                  <tr key={leg.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">
                      {leg.symbol} {leg.strike} {leg.type}
                    </td>
                    <td className="px-4 py-2.5 text-center font-sans">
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
                    <td className="px-4 py-2.5 text-right text-slate-700">
                      {leg.side === 'SELL' ? `-${qty}` : `+${qty}`}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700">
                      ₹{leg.entryPrice.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                      ₹{ltp.toFixed(2)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold ${
                        mtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatSignedINR(mtm)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

interface OrdersViewProps {
  orders: OrderRecord[];
  onClearOrders: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({ orders, onClearOrders }) => {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Session Order Book
          </h2>
          <p className="text-xs text-slate-500">
            Simulated legs added via one-click B/S actions in the Option Chain.
          </p>
        </div>
        {orders.length > 0 && (
          <button
            type="button"
            onClick={onClearOrders}
            className="text-xs font-semibold text-rose-600 hover:underline"
          >
            Clear Log
          </button>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500">
          No orders logged in this session yet. Click B or S on any strike in the Option Chain.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Time</th>
                <th className="px-4 py-2.5 text-left font-semibold">Instrument</th>
                <th className="px-4 py-2.5 text-center font-semibold">Side</th>
                <th className="px-4 py-2.5 text-right font-semibold">Lots (Qty)</th>
                <th className="px-4 py-2.5 text-right font-semibold">Price</th>
                <th className="px-4 py-2.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 font-mono">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-slate-500">{ord.timestamp}</td>
                  <td className="px-4 py-2.5 font-sans font-semibold text-slate-900">
                    {ord.symbol} {ord.strike} {ord.type}
                  </td>
                  <td className="px-4 py-2.5 text-center font-sans">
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
                  <td className="px-4 py-2.5 text-right text-slate-700">
                    {ord.lots}L ({ord.lots * getLotSize(ord.symbol)})
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-900">
                    ₹{ord.price.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-sans font-semibold text-emerald-600">
                    {ord.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
