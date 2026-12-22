import React from 'react';
import { BarChart2, Settings } from 'lucide-react';
import { ChainViewMode } from '../types/options';

interface FooterBarProps {
  chainViewMode: ChainViewMode;
  onChangeChainViewMode: (mode: ChainViewMode) => void;
  showOIBars: boolean;
  onToggleOIBars: () => void;
  showIVColumn: boolean;
  onToggleIVColumn: () => void;
  isLiveChartsActive: boolean;
  onOpenLiveCharts: () => void;
  onOpenSettings: () => void;
}

export const FooterBar: React.FC<FooterBarProps> = ({
  chainViewMode,
  onChangeChainViewMode,
  showOIBars,
  onToggleOIBars,
  showIVColumn,
  onToggleIVColumn,
  isLiveChartsActive,
  onOpenLiveCharts,
  onOpenSettings,
}) => {
  const viewModes: { key: ChainViewMode; label: string }[] = [
    { key: 'LTP', label: 'LTP View' },
    { key: 'GREEKS', label: 'Greeks View' },
    { key: 'ALL', label: 'All Column View' },
  ];

  return (
    <footer className="sticky bottom-0 z-30 shrink-0 w-full border-t border-[#1E3354] bg-[#0F1E36] text-slate-200">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        {/* Left & Center View Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* LTP / Greeks / All Column segmented group */}
          <div
            role="group"
            aria-label="Option chain column view"
            className="flex items-center rounded-md bg-[#0A1527] p-0.5"
          >
            {viewModes.map((mode) => {
              const isActive = chainViewMode === mode.key;
              return (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => onChangeChainViewMode(mode.key)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <span aria-hidden="true" className="hidden h-4 w-px bg-slate-700 sm:inline-block" />

          <button
            type="button"
            onClick={onToggleOIBars}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showOIBars
                ? 'bg-slate-700/80 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            Open with OI
          </button>

          <button
            type="button"
            onClick={onToggleIVColumn}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showIVColumn
                ? 'bg-slate-700/80 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            IV
          </button>

          <button
            type="button"
            onClick={onOpenLiveCharts}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isLiveChartsActive
                ? 'bg-orange-500 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Charts</span>
          </button>
        </div>

        {/* Right: Disclaimer & Settings */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="hidden xl:inline text-[11px] text-slate-400">
            Analytics &amp; charting tool only. F&amp;O trading involves market risk.
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
