import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Link2,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { StrategyLeg, StrategyMetrics } from '../types/options';
import { getLotSize } from '../utils/strategyMath';
import { formatINR } from '../utils/formatters';

interface LiveOrderConfirmModalProps {
  isOpen: boolean;
  symbol: string;
  legs: StrategyLeg[];
  metrics: StrategyMetrics;
  idempotencyKey: string;
  upstoxConnected: boolean;
  isSubmitting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConnectUpstox: () => void;
  onConfirm: (options: { orderType: 'MARKET' | 'LIMIT'; product: 'I' | 'D' }) => void;
}

export const LiveOrderConfirmModal: React.FC<LiveOrderConfirmModalProps> = ({
  isOpen,
  symbol,
  legs,
  metrics,
  idempotencyKey,
  upstoxConnected,
  isSubmitting,
  errorMessage,
  onCancel,
  onConnectUpstox,
  onConfirm,
}) => {
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [product, setProduct] = useState<'I' | 'D'>('I');
  const [riskAck, setRiskAck] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setRiskAck(false);
    }
  }, [isOpen, idempotencyKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onCancel]);

  if (!isOpen) return null;

  const activeLegs = legs.filter((l) => l.enabled);
  const isDebit = metrics.netPremium < 0;
  const isCredit = metrics.netPremium > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-order-modal-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onCancel();
      }}
    >
      <div className="flex max-h-[90dvh] w-[95vw] max-w-lg flex-col overflow-hidden rounded-xl border border-rose-500/40 bg-white text-slate-900 shadow-2xl sm:max-w-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-rose-100 bg-rose-50 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
              <ShieldAlert className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="live-order-modal-title"
                  className="font-display text-sm font-bold text-slate-900 sm:text-base"
                >
                  Confirm Live Broker Order
                </h2>
                <span className="rounded bg-rose-600 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-white">
                  LIVE
                </span>
              </div>
              <p className="mt-0.5 text-xs text-rose-800 sm:text-[13px]">
                Real money orders for <strong>{symbol}</strong> ({activeLegs.length}{' '}
                leg{activeLegs.length === 1 ? '' : 's'}) will be sent to your Upstox broker account.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label="Close confirmation modal"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-md p-1.5 text-slate-500 hover:bg-rose-100 hover:text-slate-900 disabled:opacity-40 sm:min-h-0 sm:min-w-0 sm:p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {!upstoxConnected && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  Upstox is not connected. Connect your broker session before placing live orders.
                </span>
              </div>
              <button
                type="button"
                onClick={onConnectUpstox}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 sm:min-h-0 sm:w-auto sm:px-2.5 sm:py-1 sm:text-[11px]"
              >
                <Link2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                <span>Connect Upstox</span>
              </button>
            </div>
          )}

          {/* Order Type & Product */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-600 sm:text-[11px]">
                Order Type
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(['MARKET', 'LIMIT'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setOrderType(t)}
                    className={`min-h-[40px] rounded-md py-1.5 text-sm font-semibold transition-colors sm:min-h-0 sm:text-xs ${
                      orderType === t
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-slate-600 sm:text-[11px]">
                Product
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    ['I', 'Intraday (I)'],
                    ['D', 'Delivery (D)'],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setProduct(code)}
                    className={`min-h-[40px] rounded-md py-1.5 text-sm font-semibold transition-colors sm:min-h-0 sm:text-xs ${
                      product === code
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Leg Breakdown: Stacked Cards on Mobile (< 640px) */}
          <div className="space-y-2 sm:hidden">
            {activeLegs.map((leg) => {
              const qty = leg.lots * getLotSize(leg.symbol);
              return (
                <div
                  key={`card-${leg.id}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold ${
                          leg.side === 'BUY'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {leg.side}
                      </span>
                      <span className="truncate font-mono font-semibold text-slate-900">
                        {leg.symbol} {leg.strike} {leg.type}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono font-bold text-slate-900">
                      ₹{leg.entryPrice.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600">
                    <span>Expiry: <strong className="font-mono text-slate-800">{leg.expiry}</strong></span>
                    <span className="font-mono font-medium text-slate-700">
                      {leg.lots}L ({qty} qty)
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Leg Breakdown Table on Tablet/Desktop (>= 640px) */}
          <div className="hidden overflow-hidden rounded-lg border border-slate-200 sm:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">B/S</th>
                    <th className="px-3 py-2 text-left">Contract</th>
                    <th className="px-3 py-2 text-left">Expiry</th>
                    <th className="px-3 py-2 text-right">Lots (Qty)</th>
                    <th className="px-3 py-2 text-right">
                      {orderType === 'LIMIT' ? 'Limit Price' : 'Est. Price'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {activeLegs.map((leg) => {
                    const qty = leg.lots * getLotSize(leg.symbol);
                    return (
                      <tr key={leg.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-sans">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              leg.side === 'BUY'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-orange-50 text-orange-700'
                            }`}
                          >
                            {leg.side}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {leg.symbol} {leg.strike} {leg.type}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{leg.expiry}</td>
                        <td className="px-3 py-2 text-right text-slate-700">
                          {leg.lots}L ({qty})
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          ₹{leg.entryPrice.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:grid-cols-3">
            <div>
              <div className="text-[10px] font-medium uppercase text-slate-500">
                Est. Net Premium
              </div>
              <div
                className={`mt-0.5 font-mono text-sm font-bold sm:text-xs ${
                  isCredit ? 'text-emerald-700' : isDebit ? 'text-slate-900' : 'text-slate-700'
                }`}
              >
                {isDebit ? 'Pay ' : isCredit ? 'Receive ' : ''}
                {formatINR(Math.abs(metrics.netPremium), 0)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium uppercase text-slate-500">
                Est. Margin
              </div>
              <div className="mt-0.5 font-mono text-sm font-bold text-slate-900 sm:text-xs">
                {formatINR(metrics.estimatedMargin, 0)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[10px] font-medium uppercase text-slate-500">
                Idempotency Key
              </div>
              <div
                title={idempotencyKey}
                className="mt-0.5 truncate font-mono text-[11px] font-medium text-slate-700"
              >
                {idempotencyKey}
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {errorMessage}
            </div>
          )}

          {/* Risk Ack & Required Disclaimer */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-700 sm:gap-2">
              <input
                type="checkbox"
                checked={riskAck}
                disabled={isSubmitting}
                onChange={(e) => setRiskAck(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-rose-600 sm:h-3.5 sm:w-3.5"
              />
              <span>
                I understand these orders execute with real capital via my broker account and cannot be undone once filled.
              </span>
            </label>
            <p className="border-t border-slate-200 pt-2 text-[11px] font-medium text-slate-500">
              Analytics &amp; charting tool only. F&amp;O trading involves market risk.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!upstoxConnected || !riskAck || activeLegs.length === 0 || isSubmitting}
            onClick={() => onConfirm({ orderType, product })}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:w-auto sm:text-xs"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin sm:h-3.5 sm:w-3.5" aria-hidden="true" />}
            <span>
              {isSubmitting
                ? 'Placing Live Orders...'
                : `Confirm & Place Live Order (${activeLegs.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
