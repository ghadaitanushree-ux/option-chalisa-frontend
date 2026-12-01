import React, { useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  ExpiryOption,
  OptionChainRow,
  StrategyLeg,
  StrategyMetrics,
} from '../types/options';
import { getLotSize } from '../utils/strategyMath';
import { formatINR } from '../utils/formatters';

interface BasketDrawerProps {
  symbol: string;
  legs: StrategyLeg[];
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  metrics: StrategyMetrics;
  isOpen: boolean;
  onToggleOpen: () => void;
  onUpdateLeg: (id: string, patch: Partial<StrategyLeg>) => void;
  onRemoveLeg: (id: string) => void;
  onClearLegs: () => void;
  onAnalyse: () => void;
  onExecutePaperTrade: () => number;
  onGoOrders: () => void;
}

export const BasketDrawer: React.FC<BasketDrawerProps> = ({
  symbol,
  legs,
  chain,
  expiries,
  metrics,
  isOpen,
  onToggleOpen,
  onUpdateLeg,
  onRemoveLeg,
  onClearLegs,
  onAnalyse,
  onExecutePaperTrade,
  onGoOrders,
}) => {
  const [execBanner, setExecBanner] = useState<string | null>(null);

  const activeLegs = legs.filter((l) => l.enabled);
  const totalActiveLots = activeLegs.reduce((sum, l) => sum + l.lots, 0);
  const totalActiveQty = activeLegs.reduce(
    (sum, l) => sum + l.lots * getLotSize(l.symbol),
    0
  );
  const activeSymbolLotSize = getLotSize(symbol);
  const isDebit = metrics.netPremium > 0;
  const isCredit = metrics.netPremium < 0;

  const getExpiryLabel = (expiryId: string) => {
    const match = expiries.find((e) => e.id === expiryId || e.shortLabel === expiryId);
    return match ? match.shortLabel : expiryId;
  };

  const getLiveLtp = (strike: number, type: 'CE' | 'PE') => {
    const row = chain.find((r) => r.strike === strike);
    if (!row) return 0;
    return type === 'CE' ? row.call.ltp : row.put.ltp;
  };

  const handlePaperExecute = () => {
    const executedCount = onExecutePaperTrade();
    if (executedCount > 0) {
      setExecBanner(
        `Paper trade executed for ${executedCount} leg${executedCount > 1 ? 's' : ''}.`
      );
      window.setTimeout(() => setExecBanner(null), 5000);
    }
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-12 right-4 z-40 sm:right-6">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-xl">
          <button
            type="button"
            onClick={onToggleOpen}
            className="inline-flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ShoppingBag className="h-4 w-4 text-orange-500" aria-hidden="true" />
            <span>Basket</span>
            <span
              className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-bold ${
                activeLegs.length > 0
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {activeLegs.length}
            </span>
            {activeLegs.length > 0 && (
              <span className="hidden border-l border-slate-200 pl-2 font-mono text-[11px] font-medium text-slate-600 sm:inline">
                {isDebit ? 'Dr ' : isCredit ? 'Cr ' : ''}
                {formatINR(Math.abs(metrics.netPremium), 2)} · Margin{' '}
                {formatINR(metrics.estimatedMargin)}
              </span>
            )}
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </button>

          {activeLegs.length > 0 && (
            <button
              type="button"
              onClick={onAnalyse}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-orange-600"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Analyse</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label="Strategy Basket Drawer"
      className="fixed bottom-12 right-4 z-40 flex max-h-[72vh] w-[480px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:right-6"
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-orange-500" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Strategy Basket
          </h2>
          <span
            className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-bold ${
              activeLegs.length > 0
                ? 'bg-orange-500 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {activeLegs.length}
          </span>
          <span className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 sm:inline">
            1 Lot = {activeSymbolLotSize} Qty
          </span>
        </div>

        <div className="flex items-center gap-2">
          {legs.length > 0 && (
            <button
              type="button"
              onClick={onClearLegs}
              className="rounded px-2 py-1 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50"
            >
              Clear All
            </button>
          )}
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label="Minimize Basket"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Execution Confirmation Banner */}
      {execBanner && (
        <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {execBanner}
          </span>
          <button
            type="button"
            onClick={onGoOrders}
            className="font-semibold text-emerald-700 underline hover:text-emerald-900"
          >
            View Orders
          </button>
        </div>
      )}

      {/* Basket Legs List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
        {legs.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <p className="text-xs font-semibold text-slate-800">
              Your Strategy Basket is empty
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Hover any row in the Option Chain and click{' '}
              <span className="font-bold text-blue-600">B</span> or{' '}
              <span className="font-bold text-orange-600">S</span> to build a multi-leg
              strategy without leaving the chain.
            </p>
          </div>
        ) : (
          legs.map((leg) => {
            const liveLtp = getLiveLtp(leg.strike, leg.type);
            const priceDiffers = liveLtp > 0 && Math.abs(liveLtp - leg.entryPrice) >= 0.1;

            return (
              <div
                key={leg.id}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-opacity ${
                  leg.enabled ? 'bg-white opacity-100' : 'bg-slate-50/70 opacity-50'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={leg.enabled}
                    onChange={(e) =>
                      onUpdateLeg(leg.id, { enabled: e.target.checked })
                    }
                    aria-label={`Enable ${leg.side} ${leg.strike} ${leg.type}`}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-orange-500 cursor-pointer shrink-0"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLeg(leg.id, {
                        side: leg.side === 'BUY' ? 'SELL' : 'BUY',
                      })
                    }
                    title="Toggle Buy / Sell"
                    className={`h-6 w-7 shrink-0 rounded font-sans text-[11px] font-bold transition-colors ${
                      leg.side === 'BUY'
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : 'bg-orange-500 text-white hover:bg-orange-600'
                    }`}
                  >
                    {leg.side === 'BUY' ? 'B' : 'S'}
                  </button>

                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-semibold text-slate-900">
                      {leg.symbol} {leg.strike} {leg.type}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {getExpiryLabel(leg.expiry)}
                      {liveLtp > 0 && (
                        <span className="ml-1.5 font-mono">
                          · LTP ₹{liveLtp.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Lots Stepper */}
                  <div className="flex items-center rounded border border-slate-300 bg-white">
                    <button
                      type="button"
                      aria-label="Decrease lots"
                      onClick={() =>
                        onUpdateLeg(leg.id, { lots: Math.max(1, leg.lots - 1) })
                      }
                      className="px-1 py-1 text-slate-500 hover:text-slate-900"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[34px] px-1 text-center font-mono text-[11px] font-semibold text-slate-800">
                      {leg.lots}L
                    </span>
                    <button
                      type="button"
                      aria-label="Increase lots"
                      onClick={() => onUpdateLeg(leg.id, { lots: leg.lots + 1 })}
                      className="px-1 py-1 text-slate-500 hover:text-slate-900"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  {/* Entry Price Input */}
                  <div className="flex items-center gap-0.5">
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
                      className="w-[68px] rounded border border-slate-300 bg-white px-1.5 py-1 text-right font-mono text-[11px] text-slate-900 focus:border-blue-500 focus:outline-none"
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

                  <button
                    type="button"
                    aria-label={`Remove ${leg.strike} ${leg.type}`}
                    onClick={() => onRemoveLeg(leg.id)}
                    className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Summary Metrics + Action Buttons */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
        <div className="grid grid-cols-3 gap-2 pb-3 text-xs">
          <div>
            <div className="text-[10px] font-medium text-slate-500">
              {isDebit ? 'Net Debit' : isCredit ? 'Net Credit' : 'Net Premium'}
            </div>
            <div
              className={`mt-0.5 font-mono text-xs font-bold ${
                isCredit
                  ? 'text-emerald-600'
                  : isDebit
                  ? 'text-amber-700'
                  : 'text-slate-900'
              }`}
            >
              {formatINR(Math.abs(metrics.netPremium), 2)}{' '}
              <span className="font-sans text-[10px] font-normal text-slate-500">
                {isDebit ? 'Dr' : isCredit ? 'Cr' : ''}
              </span>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-medium text-slate-500">Est. Margin</div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">
              {formatINR(metrics.estimatedMargin)}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] font-medium text-slate-500">
              Qty ({totalActiveLots}L)
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900">
              {totalActiveQty.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={activeLegs.length === 0}
            onClick={handlePaperExecute}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Execute / Paper Trade
          </button>

          <button
            type="button"
            disabled={activeLegs.length === 0}
            onClick={onAnalyse}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Analyse</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
