import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  Clock,
  Flame,
  Link2,
  Loader2,
  Radio,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FeedMode, OiAlertConfig, OiDropAlert } from '../types/options';
import {
  OI_ALERT_INDEX_LIST,
  OI_DROP_PRESETS,
  deriveOiAlertsWsUrl,
  formatIndianContracts,
  formatOiDropCompact,
} from '../utils/oiAlertEngine';

interface OiAlertsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: OiDropAlert[];
  config: OiAlertConfig;
  onUpdateConfig: (patch: Partial<OiAlertConfig>) => void;
  onInspectAlert: (alert: OiDropAlert) => void;
  onMarkAllRead: () => void;
  onClearAlerts: () => void;
  onTestSound: () => void;
  onSimulateDropAlert: () => void;
  wsConnected: boolean;
  isMarketOpen: boolean;
  istTimeLabel: string;
  isLiveFeedActive: boolean;
  feedMode: FeedMode;
  oiWsUrl?: string;
  upstoxConnected?: boolean;
  isConnectingUpstox?: boolean;
  onConnectUpstox?: () => void;
}

export const OiAlertsDrawer: React.FC<OiAlertsDrawerProps> = ({
  isOpen,
  onClose,
  alerts,
  config,
  onUpdateConfig,
  onInspectAlert,
  onMarkAllRead,
  onClearAlerts,
  onTestSound,
  onSimulateDropAlert,
  wsConnected,
  isMarketOpen,
  istTimeLabel,
  isLiveFeedActive,
  feedMode,
  oiWsUrl,
  upstoxConnected = true,
  isConnectingUpstox = false,
  onConnectUpstox,
}) => {
  const [selectedIndexFilter, setSelectedIndexFilter] = useState<string>('ALL');

  const filteredAlerts = useMemo(() => {
    if (selectedIndexFilter === 'ALL') return alerts;
    return alerts.filter((a) => a.symbol === selectedIndexFilter);
  }, [alerts, selectedIndexFilter]);

  const unreadCount = useMemo(
    () => alerts.filter((a) => !a.read).length,
    [alerts]
  );

  if (!isOpen) return null;

  const sourceBadge = (source: OiDropAlert['source']) => {
    switch (source) {
      case 'WS_ALERT':
        return { label: 'WS Alert', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'REST_ALERT':
        return { label: 'API Alert', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
      case 'LIVE_TICK':
        return { label: 'Live Tick', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
      default:
        return { label: 'Mock Sim', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end pointer-events-none">
      {/* Subtle click-to-close edge without blocking visibility */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="pointer-events-auto fixed inset-0 bg-slate-900/20 backdrop-blur-[1px]"
      />

      <aside
        aria-label="OI Unwinding Alerts Drawer"
        className="pointer-events-auto relative z-10 flex h-full w-[440px] max-w-full flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 border border-rose-200">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  OI Unwinding Alerts
                </h2>
                {unreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1.5 font-mono text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    wsConnected ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  <Radio className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {wsConnected
                      ? oiWsUrl || deriveOiAlertsWsUrl('')
                      : 'Chain Tick + /api/oi-alerts'}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close OI Alerts Drawer"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Connect Upstox Prompt for Real-Time Tick & Live Option Chain */}
        {!upstoxConnected && onConnectUpstox && (
          <div className="flex items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/80 px-4 py-2 text-[11px] text-slate-700">
            <span>Connect Upstox for Real-Time Tick &amp; Live Option Chain</span>
            <button
              type="button"
              onClick={onConnectUpstox}
              disabled={isConnectingUpstox}
              className="inline-flex shrink-0 items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-70"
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

        {/* Market Hours & Live Feed Status Banner */}
        {!isMarketOpen ? (
          <div
            role="status"
            className="flex items-start gap-2 border-b border-amber-200 bg-amber-50/80 px-4 py-2 text-[11px] text-amber-900"
          >
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <div className="font-semibold">Market Closed — Alerts Paused</div>
              <div className="text-[10px] text-amber-800/90">
                NSE F&amp;O hours: Mon–Fri, 09:15 AM – 03:30 PM IST (Now {istTimeLabel} IST).
              </div>
            </div>
          </div>
        ) : !isLiveFeedActive ? (
          <div
            role="status"
            className="flex items-start gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-2 text-[11px] text-slate-700"
          >
            <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
            <div>
              <div className="font-semibold">Live Feed Inactive — Alerts Paused</div>
              <div className="text-[10px] text-slate-600">
                {feedMode === 'MOCK'
                  ? 'Mock Sim active. Switch to Live Feed or connect Upstox to detect sudden OI drops.'
                  : 'Waiting for Live Feed connection from backend.'}
              </div>
            </div>
          </div>
        ) : (
          <div
            role="status"
            className="flex items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/70 px-4 py-1.5 text-[11px] text-emerald-800"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>Live Tick Monitoring Active</span>
            </span>
            <span className="font-mono text-[10px] text-emerald-700">
              {istTimeLabel} IST
            </span>
          </div>
        )}

        {/* Threshold Range & Presets Panel */}
        <div className="border-b border-slate-200 bg-white px-4 py-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
              OI Drop Threshold (1L – 1Cr+)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ soundEnabled: !config.soundEnabled })
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  config.soundEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                {config.soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{config.soundEnabled ? 'Sound ON' : 'Sound OFF'}</span>
              </button>
              <button
                type="button"
                onClick={onTestSound}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                Beep
              </button>
              <button
                type="button"
                disabled={!isMarketOpen || !isLiveFeedActive}
                title={
                  !isMarketOpen
                    ? 'Market Closed — Alerts Paused'
                    : !isLiveFeedActive
                    ? 'Requires Active Live Feed'
                    : 'Simulate live OI drop alert'
                }
                onClick={onSimulateDropAlert}
                className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                  !isMarketOpen || !isLiveFeedActive
                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                    : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                Test Alert
              </button>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1.5">
            {OI_DROP_PRESETS.map((preset) => {
              const active = config.minDrop === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      minDrop: preset.value,
                      maxDrop:
                        config.maxDrop !== null && config.maxDrop < preset.value
                          ? null
                          : config.maxDrop,
                    })
                  }
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-rose-500 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Min & Max OI Drop Inputs */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="oi-min-drop-input"
                className="flex items-center justify-between text-[10px] font-semibold text-slate-500"
              >
                <span>Min OI Drop</span>
                <span className="font-mono text-rose-600">
                  {formatOiDropCompact(config.minDrop)}
                </span>
              </label>
              <input
                id="oi-min-drop-input"
                type="number"
                min={10000}
                step={50000}
                value={config.minDrop}
                onChange={(e) => {
                  const val = Math.max(10_000, Number(e.target.value) || 100_000);
                  onUpdateConfig({ minDrop: val });
                }}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="oi-max-drop-input"
                className="flex items-center justify-between text-[10px] font-semibold text-slate-500"
              >
                <span>Max OI Drop (blank = 1Cr+)</span>
                <span className="font-mono text-slate-600">
                  {config.maxDrop !== null
                    ? formatOiDropCompact(config.maxDrop)
                    : '1 Cr+'}
                </span>
              </label>
              <input
                id="oi-max-drop-input"
                type="number"
                min={config.minDrop}
                step={500000}
                placeholder="1,00,00,000+ (No limit)"
                value={config.maxDrop ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (!raw) {
                    onUpdateConfig({ maxDrop: null });
                    return;
                  }
                  const val = Number(raw);
                  if (Number.isFinite(val) && val > 0) {
                    onUpdateConfig({ maxDrop: val });
                  }
                }}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 placeholder:font-sans placeholder:text-[11px] placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Index Filter Pills */}
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {(['ALL', ...OI_ALERT_INDEX_LIST] as const).map((idxSym) => {
              const active = selectedIndexFilter === idxSym;
              return (
                <button
                  key={idxSym}
                  type="button"
                  onClick={() => setSelectedIndexFilter(idxSym)}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {idxSym}
                </button>
              );
            })}
          </div>
        </div>

        {/* Feed Controls Bar */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2 text-[11px]">
          <span className="font-medium text-slate-600">
            Showing{' '}
            <strong className="font-mono text-slate-900">
              {filteredAlerts.length}
            </strong>{' '}
            alert{filteredAlerts.length === 1 ? '' : 's'}
          </span>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-800"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark read</span>
              </button>
            )}
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={onClearAlerts}
                className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Alerts List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
          {filteredAlerts.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                {!isMarketOpen ? (
                  <Clock className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Flame className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
              <p className="mt-3 text-xs font-semibold text-slate-800">
                {!isMarketOpen
                  ? 'Market Closed — Alerts Paused'
                  : !isLiveFeedActive
                  ? 'Live Feed Required for OI Drop Alerts'
                  : 'Monitoring Live F&O Ticks for OI Unwinding'}
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-slate-500">
                {!isMarketOpen ? (
                  <>
                    Alerts only trigger during active NSE market hours (Mon–Fri,
                    09:15 AM – 03:30 PM IST) when Live Feed is connected.
                  </>
                ) : (
                  <>
                    Watching NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, NIFTYNXT50,
                    and SENSEX for sudden consecutive tick OI drops of{' '}
                    <strong className="font-mono text-slate-700">
                      {formatOiDropCompact(config.minDrop)}
                    </strong>{' '}
                    {config.maxDrop !== null
                      ? `to ${formatOiDropCompact(config.maxDrop)}`
                      : 'to 1.00 Cr+'}
                    .
                  </>
                )}
              </p>
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const src = sourceBadge(alert.source);
              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() => onInspectAlert(alert)}
                  className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-blue-50/40 ${
                    alert.read ? 'bg-white' : 'bg-rose-50/35'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!alert.read && (
                        <span
                          aria-label="Unread"
                          className="h-2 w-2 rounded-full bg-rose-600"
                        />
                      )}
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        {alert.symbol}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {alert.strike}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          alert.optionType === 'CE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-orange-50 text-orange-700 border border-orange-200'
                        }`}
                      >
                        {alert.optionType}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${src.cls}`}
                      >
                        {src.label}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-mono text-sm font-bold text-rose-600">
                        -{formatOiDropCompact(alert.dropAmount)}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-rose-500">
                        (-{formatIndianContracts(alert.dropAmount)} OI
                        {alert.dropPct > 0 ? ` · -${alert.dropPct.toFixed(1)}%` : ''})
                      </span>
                    </div>

                    {alert.prevOi > 0 && (
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                        {formatOiDropCompact(alert.prevOi)} →{' '}
                        {formatOiDropCompact(alert.currentOi)}
                        {alert.expiry ? ` · Exp ${alert.expiry}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="font-mono text-[10px] text-slate-500">
                      {alert.timestamp}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600">
                      <span>View</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
