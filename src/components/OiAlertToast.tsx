import React from 'react';
import { ArrowUpRight, Flame, X } from 'lucide-react';
import { OiDropAlert } from '../types/options';
import { formatOiDropCompact } from '../utils/oiAlertEngine';

interface OiAlertToastProps {
  toasts: OiDropAlert[];
  onInspectAlert: (alert: OiDropAlert) => void;
  onDismissToast: (id: string) => void;
}

export const OiAlertToast: React.FC<OiAlertToastProps> = ({
  toasts,
  onInspectAlert,
  onDismissToast,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Real-time OI Drop Alerts"
      className="pointer-events-none fixed right-4 top-16 z-50 flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2 sm:right-6"
    >
      {toasts.map((alert) => (
        <div
          key={alert.id}
          role="status"
          className="pointer-events-auto flex items-start justify-between gap-2.5 rounded-xl border border-rose-200 bg-white/95 p-3 shadow-xl backdrop-blur-xs ring-1 ring-rose-500/15"
        >
          <button
            type="button"
            onClick={() => onInspectAlert(alert)}
            className="flex min-w-0 flex-1 items-start gap-2.5 text-left group"
          >
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 ring-1 ring-rose-200">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-900 group-hover:text-blue-700">
                  {alert.symbol} {alert.strike} {alert.optionType}
                </span>
                <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                  -{formatOiDropCompact(alert.dropAmount)} OI
                </span>
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-slate-700">
                {alert.symbol} {alert.strike} {alert.optionType}: -
                {formatOiDropCompact(alert.dropAmount)} OI unwound
                {alert.dropPct > 0 ? ` (-${alert.dropPct.toFixed(1)}%)` : ''}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                <span className="font-mono">{alert.timestamp}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-blue-600 group-hover:underline">
                  <span>Jump to strike</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
            </div>
          </button>

          <button
            type="button"
            aria-label="Dismiss OI alert toast"
            onClick={() => onDismissToast(alert.id)}
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
