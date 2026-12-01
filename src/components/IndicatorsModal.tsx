import React, { useState } from 'react';
import {
  Activity,
  Eye,
  EyeOff,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  ChartIndicatorConfig,
  ChartThemeMode,
  IndicatorType,
  PriceSource,
  formatIndicatorLabel,
} from '../utils/chartEngine';

const INDICATOR_PALETTE = [
  '#F59E0B',
  '#2563EB',
  '#9333EA',
  '#16A34A',
  '#EF4444',
  '#0EA5E9',
  '#F97316',
  '#EC4899',
];

const QUICK_EMA_PERIODS = [5, 9, 13, 20, 26, 50, 100, 200];
const QUICK_SMA_PERIODS = [10, 20, 50, 100, 200];

interface IndicatorEditPopoverProps {
  indicator: ChartIndicatorConfig;
  theme?: ChartThemeMode;
  onUpdate: (patch: Partial<ChartIndicatorConfig>) => void;
  onClose: () => void;
}

export const IndicatorEditPopover: React.FC<IndicatorEditPopoverProps> = ({
  indicator,
  theme = 'light',
  onUpdate,
  onClose,
}) => {
  const isDark = theme === 'dark';
  const showPeriod =
    indicator.type === 'EMA' ||
    indicator.type === 'SMA' ||
    indicator.type === 'BB' ||
    indicator.type === 'RSI';
  const showSource =
    indicator.type === 'EMA' ||
    indicator.type === 'SMA' ||
    indicator.type === 'BB' ||
    indicator.type === 'RSI';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`w-64 rounded-lg border p-3 shadow-2xl ${
        isDark
          ? 'border-slate-700 bg-[#151a24] text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div
        className={`mb-2.5 flex items-center justify-between border-b pb-1.5 ${
          isDark ? 'border-slate-800' : 'border-slate-100'
        }`}
      >
        <span className="text-xs font-bold">
          Edit {formatIndicatorLabel(indicator)}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close indicator settings"
          className={`rounded p-0.5 ${
            isDark ? 'hover:bg-[#1e2532]' : 'hover:bg-slate-100'
          }`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2.5 text-xs">
        {showPeriod && (
          <div className="flex items-center justify-between gap-2">
            <label className="font-medium text-slate-400">Length</label>
            <input
              type="number"
              min={2}
              max={500}
              value={indicator.period}
              onChange={(e) => {
                const v = Math.max(2, Math.min(500, Number(e.target.value) || 2));
                onUpdate({ period: v });
              }}
              className={`w-24 rounded border px-2 py-1 font-mono text-xs focus:outline-none ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117] text-slate-100 focus:border-[#f97316]'
                  : 'border-slate-300 bg-white text-slate-900 focus:border-[#f97316]'
              }`}
            />
          </div>
        )}

        {indicator.type === 'BB' && (
          <div className="flex items-center justify-between gap-2">
            <label className="font-medium text-slate-400">StdDev</label>
            <input
              type="number"
              min={0.5}
              max={5}
              step={0.5}
              value={indicator.stdDev ?? 2}
              onChange={(e) => {
                const v = Math.max(0.5, Math.min(5, Number(e.target.value) || 2));
                onUpdate({ stdDev: v });
              }}
              className={`w-24 rounded border px-2 py-1 font-mono text-xs focus:outline-none ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117] text-slate-100 focus:border-[#f97316]'
                  : 'border-slate-300 bg-white text-slate-900 focus:border-[#f97316]'
              }`}
            />
          </div>
        )}

        {showSource && (
          <div className="flex items-center justify-between gap-2">
            <label className="font-medium text-slate-400">Source</label>
            <select
              value={indicator.source}
              onChange={(e) =>
                onUpdate({ source: e.target.value as PriceSource })
              }
              className={`w-24 rounded border px-1.5 py-1 font-mono text-xs focus:outline-none ${
                isDark
                  ? 'border-slate-700 bg-[#0d1117] text-slate-100 focus:border-[#f97316]'
                  : 'border-slate-300 bg-white text-slate-900 focus:border-[#f97316]'
              }`}
            >
              <option value="close">close</option>
              <option value="hlc3">hlc3</option>
              <option value="ohlc4">ohlc4</option>
              <option value="open">open</option>
              <option value="high">high</option>
              <option value="low">low</option>
            </select>
          </div>
        )}

        <div>
          <div className="mb-1 font-medium text-slate-400">Line Color</div>
          <div className="flex flex-wrap gap-1.5">
            {INDICATOR_PALETTE.map((hex) => {
              const active = indicator.color.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onUpdate({ color: hex })}
                  style={{ backgroundColor: hex }}
                  className={`h-5 w-5 rounded-full border transition-transform ${
                    active
                      ? 'scale-110 ring-2 ring-[#f97316] ring-offset-1'
                      : 'border-slate-400/40 hover:scale-110'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-slate-400">Thickness</span>
          <div className="flex items-center gap-1">
            {([1, 2, 3, 4] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onUpdate({ lineWidth: w })}
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                  indicator.lineWidth === w
                    ? 'bg-[#f97316] text-white'
                    : isDark
                    ? 'bg-[#1e2532] text-slate-300 hover:bg-[#2a3447]'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {w}px
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface IndicatorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  paneTitle: string;
  indicators: ChartIndicatorConfig[];
  showOiProfile: boolean;
  onToggleOiProfile: (next: boolean) => void;
  onAddIndicator: (ind: ChartIndicatorConfig) => void;
  onUpdateIndicator: (id: string, patch: Partial<ChartIndicatorConfig>) => void;
  onRemoveIndicator: (id: string) => void;
  theme?: ChartThemeMode;
}

export const IndicatorsModal: React.FC<IndicatorsModalProps> = ({
  isOpen,
  onClose,
  paneTitle,
  indicators,
  showOiProfile,
  onToggleOiProfile,
  onAddIndicator,
  onUpdateIndicator,
  onRemoveIndicator,
  theme = 'light',
}) => {
  const [search, setSearch] = useState('');
  const [customEmaPeriod, setCustomEmaPeriod] = useState(9);
  const [customSmaPeriod, setCustomSmaPeriod] = useState(50);
  const [editingId, setEditingId] = useState<string | null>(null);

  if (!isOpen) return null;
  const isDark = theme === 'dark';

  const pickNextColor = (type: IndicatorType, offset = 0): string => {
    const count = indicators.filter((i) => i.type === type).length + offset;
    return INDICATOR_PALETTE[count % INDICATOR_PALETTE.length];
  };

  const addQuick = (type: IndicatorType, period: number, stdDev?: number) => {
    onAddIndicator({
      id: `ind-${type.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      type,
      period,
      stdDev,
      source: 'close',
      color:
        type === 'VWAP'
          ? '#0EA5E9'
          : type === 'BB'
          ? '#6366F1'
          : type === 'RSI'
          ? '#F97316'
          : pickNextColor(type),
      lineWidth: type === 'EMA' && period <= 9 ? 1 : 2,
      visible: true,
    });
  };

  const q = search.trim().toLowerCase();
  const matches = (text: string) => !q || text.toLowerCase().includes(q);
  const hasVwap = indicators.some((i) => i.type === 'VWAP');
  const hasBb = indicators.some((i) => i.type === 'BB');
  const hasRsi = indicators.some((i) => i.type === 'RSI');
  const hasVol = indicators.some((i) => i.type === 'VOLUME');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
    >
      <div
        role="dialog"
        aria-label="Chart Indicators Manager"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border shadow-2xl ${
          isDark
            ? 'border-slate-700 bg-[#151a24] text-slate-100'
            : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-4 py-3 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#f97316]" />
            <div>
              <h3 className="text-sm font-bold">Indicators &amp; Overlays</h3>
              <p className="text-[11px] text-slate-400">
                Applying to active window: {paneTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Indicators dialog"
            className={`rounded p-1 ${
              isDark ? 'hover:bg-[#1e2532]' : 'hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className={`border-b px-4 py-2.5 ${
            isDark ? 'border-slate-800' : 'border-slate-100'
          }`}
        >
          <div
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
              isDark
                ? 'border-slate-700 bg-[#0d1117]'
                : 'border-slate-300 bg-slate-50'
            }`}
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search EMA, SMA, VWAP, Bollinger Bands, RSI, Volume, OI Profile..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-2">
          {/* Library Column */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Add Indicators
            </div>

            {matches('ema exponential moving average') && (
              <div
                className={`rounded-lg border p-2.5 ${
                  isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold">
                    EMA (Exponential Moving Average)
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={2}
                      max={500}
                      value={customEmaPeriod}
                      onChange={(e) =>
                        setCustomEmaPeriod(Math.max(2, Number(e.target.value) || 9))
                      }
                      className={`w-14 rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                        isDark
                          ? 'border-slate-700 bg-[#151a24] text-slate-100'
                          : 'border-slate-300 bg-white'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => addQuick('EMA', customEmaPeriod)}
                      className="inline-flex items-center gap-0.5 rounded bg-[#f97316] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#ea580c]"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {QUICK_EMA_PERIODS.map((p) => (
                    <button
                      key={`q-ema-${p}`}
                      type="button"
                      onClick={() => addQuick('EMA', p)}
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                        isDark
                          ? 'bg-[#1e2532] text-slate-200 hover:bg-[#f97316] hover:text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-orange-100 hover:text-[#ea580c]'
                      }`}
                    >
                      + EMA {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {matches('sma simple moving average') && (
              <div
                className={`rounded-lg border p-2.5 ${
                  isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold">
                    SMA (Simple Moving Average)
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={2}
                      max={500}
                      value={customSmaPeriod}
                      onChange={(e) =>
                        setCustomSmaPeriod(Math.max(2, Number(e.target.value) || 50))
                      }
                      className={`w-14 rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                        isDark
                          ? 'border-slate-700 bg-[#151a24] text-slate-100'
                          : 'border-slate-300 bg-white'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => addQuick('SMA', customSmaPeriod)}
                      className="inline-flex items-center gap-0.5 rounded bg-[#2563EB] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {QUICK_SMA_PERIODS.map((p) => (
                    <button
                      key={`q-sma-${p}`}
                      type="button"
                      onClick={() => addQuick('SMA', p)}
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                        isDark
                          ? 'bg-[#1e2532] text-slate-200 hover:bg-[#2563EB] hover:text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-blue-100 hover:text-blue-700'
                      }`}
                    >
                      + SMA {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {matches('vwap volume weighted average price') && (
                <div
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">VWAP</div>
                    <div className="text-[11px] text-slate-400">
                      Volume Weighted Average Price
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasVwap) addQuick('VWAP', 1);
                    }}
                    disabled={hasVwap}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      hasVwap
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[#f97316] text-white hover:bg-[#ea580c]'
                    }`}
                  >
                    {hasVwap ? 'Added' : '+ Add'}
                  </button>
                </div>
              )}

              {matches('bb bollinger bands') && (
                <div
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">Bollinger Bands</div>
                    <div className="text-[11px] text-slate-400">
                      20-period ± 2 StdDev envelope
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasBb) addQuick('BB', 20, 2);
                    }}
                    disabled={hasBb}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      hasBb
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[#f97316] text-white hover:bg-[#ea580c]'
                    }`}
                  >
                    {hasBb ? 'Added' : '+ Add'}
                  </button>
                </div>
              )}

              {matches('rsi relative strength index') && (
                <div
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">RSI (14)</div>
                    <div className="text-[11px] text-slate-400">
                      Relative Strength Index oscillator pane
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasRsi) addQuick('RSI', 14);
                    }}
                    disabled={hasRsi}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      hasRsi
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[#f97316] text-white hover:bg-[#ea580c]'
                    }`}
                  >
                    {hasRsi ? 'Added' : '+ Add'}
                  </button>
                </div>
              )}

              {matches('volume histogram') && (
                <div
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">Volume</div>
                    <div className="text-[11px] text-slate-400">
                      Bottom volume histogram bars
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasVol) addQuick('VOLUME', 1);
                    }}
                    disabled={hasVol}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      hasVol
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[#f97316] text-white hover:bg-[#ea580c]'
                    }`}
                  >
                    {hasVol ? 'Added' : '+ Add'}
                  </button>
                </div>
              )}

              {matches('oi profile open interest') && (
                <div
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    isDark ? 'border-slate-800 bg-[#0d1117]/60' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold">OI Profile</div>
                    <div className="text-[11px] text-slate-400">
                      Call / Put strike OI bars on price axis
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleOiProfile(!showOiProfile)}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      showOiProfile
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {showOiProfile ? 'Enabled' : 'Enable'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Active Indicators Column */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active on Chart ({indicators.length})
            </div>

            {indicators.length === 0 ? (
              <div
                className={`rounded-lg border border-dashed p-6 text-center text-xs text-slate-400 ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                }`}
              >
                No indicators active. Add EMA, SMA, VWAP, Bollinger Bands, or RSI
                from the left.
              </div>
            ) : (
              <div className="space-y-2">
                {indicators.map((ind) => {
                  const isEditing = editingId === ind.id;
                  return (
                    <div
                      key={ind.id}
                      className={`rounded-lg border p-2.5 ${
                        isDark
                          ? 'border-slate-800 bg-[#0d1117]/70'
                          : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            style={{ backgroundColor: ind.color }}
                            className="h-2.5 w-2.5 rounded-full"
                          />
                          <span
                            className={`text-xs font-bold ${
                              ind.visible ? '' : 'line-through opacity-50'
                            }`}
                          >
                            {formatIndicatorLabel(ind)}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {ind.source} · {ind.lineWidth}px
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                            onClick={() =>
                              onUpdateIndicator(ind.id, { visible: !ind.visible })
                            }
                            className={`rounded p-1 ${
                              isDark ? 'hover:bg-[#1e2532]' : 'hover:bg-slate-200'
                            }`}
                          >
                            {ind.visible ? (
                              <Eye className="h-3.5 w-3.5 text-slate-400" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                            )}
                          </button>

                          <button
                            type="button"
                            title="Edit indicator parameters"
                            onClick={() =>
                              setEditingId(isEditing ? null : ind.id)
                            }
                            className={`rounded p-1 ${
                              isEditing
                                ? 'bg-[#f97316]/20 text-[#f97316]'
                                : isDark
                                ? 'hover:bg-[#1e2532]'
                                : 'hover:bg-slate-200'
                            }`}
                          >
                            <Settings className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            title="Remove indicator"
                            onClick={() => onRemoveIndicator(ind.id)}
                            className="rounded p-1 text-rose-500 hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mt-2 flex justify-end">
                          <IndicatorEditPopover
                            indicator={ind}
                            theme={theme}
                            onUpdate={(patch) => onUpdateIndicator(ind.id, patch)}
                            onClose={() => setEditingId(null)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div
          className={`flex items-center justify-end border-t px-4 py-2.5 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#f97316] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
