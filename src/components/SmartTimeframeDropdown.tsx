import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Clock, Star } from 'lucide-react';
import {
  CandleTimeframe,
  ChartThemeMode,
  TIMEFRAME_GROUPS,
} from '../utils/chartEngine';

interface SmartTimeframeDropdownProps {
  value: CandleTimeframe;
  pinned: CandleTimeframe[];
  onChange: (tf: CandleTimeframe) => void;
  onTogglePin: (tf: CandleTimeframe) => void;
  theme?: ChartThemeMode;
  compact?: boolean;
  align?: 'left' | 'right';
}

export const SmartTimeframeDropdown: React.FC<SmartTimeframeDropdownProps> = ({
  value,
  pinned,
  onChange,
  onTogglePin,
  theme = 'light',
  compact = false,
  align = 'left',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const isDark = theme === 'dark';

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((p) => !p);
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Timeframe ${value}`}
        title="Select timeframe (1m to 1M)"
        className={`inline-flex items-center gap-1 rounded border font-mono font-semibold transition-colors ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
        } ${
          isDark
            ? isOpen
              ? 'border-[#f97316] bg-[#f97316]/15 text-[#fb923c]'
              : 'border-slate-700 bg-[#1e2532] text-slate-100 hover:border-slate-500 hover:bg-[#263042]'
            : isOpen
            ? 'border-[#f97316] bg-orange-50 text-[#ea580c]'
            : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50'
        }`}
      >
        <Clock className="h-3 w-3 opacity-75" />
        <span>{value}</span>
        <ChevronDown
          className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Timeframe intervals"
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full z-50 mt-1.5 w-64 rounded-lg border p-2 shadow-2xl ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${
            isDark
              ? 'border-slate-700 bg-[#151a24] text-slate-100'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          {/* Pinned Favorites Quick Row */}
          {pinned.length > 0 && (
            <div
              className={`mb-2 border-b pb-2 ${
                isDark ? 'border-slate-800' : 'border-slate-100'
              }`}
            >
              <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-semibold text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-2.5 w-2.5 fill-[#f97316] text-[#f97316]" />
                  Pinned Favorites
                </span>
                <span>1-Click</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {pinned.map((tf) => {
                  const active = tf === value;
                  return (
                    <button
                      key={`pin-${tf}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange(tf);
                        setIsOpen(false);
                      }}
                      className={`rounded px-2 py-1 font-mono text-[11px] font-bold transition-colors ${
                        active
                          ? 'bg-[#f97316] text-white'
                          : isDark
                          ? 'bg-[#1e2532] text-slate-200 hover:bg-[#2a3447]'
                          : 'bg-slate-100 text-slate-700 hover:bg-orange-50 hover:text-[#ea580c]'
                      }`}
                    >
                      {tf}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Grouped Intervals */}
          <div className="space-y-2">
            {TIMEFRAME_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="mb-1 px-1 text-[10px] font-semibold text-slate-400">
                  {group.label}
                </div>
                <div className="grid grid-cols-1 gap-0.5">
                  {group.items.map((item) => {
                    const active = item.tf === value;
                    const isPinned = pinned.includes(item.tf);
                    return (
                      <div
                        key={item.tf}
                        className={`flex items-center justify-between rounded px-1.5 py-1 transition-colors ${
                          active
                            ? isDark
                              ? 'bg-[#f97316]/20 text-[#fb923c]'
                              : 'bg-orange-50 text-[#ea580c]'
                            : isDark
                            ? 'hover:bg-[#1e2532]'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChange(item.tf);
                            setIsOpen(false);
                          }}
                          className="flex flex-1 items-center justify-between pr-2 text-left text-xs"
                        >
                          <span className="font-mono font-bold">{item.tf}</span>
                          <span
                            className={`text-[11px] ${
                              active
                                ? isDark
                                  ? 'text-[#fdba74]'
                                  : 'text-[#ea580c]'
                                : 'text-slate-400'
                            }`}
                          >
                            {item.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          title={isPinned ? 'Unpin timeframe' : 'Pin to favorites'}
                          aria-label={isPinned ? `Unpin ${item.tf}` : `Pin ${item.tf}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(item.tf);
                          }}
                          className={`rounded p-1 transition-colors ${
                            isPinned
                              ? 'text-[#f97316] hover:bg-[#f97316]/15'
                              : 'text-slate-400 hover:bg-slate-200/40 hover:text-slate-600'
                          }`}
                        >
                          <Star
                            className={`h-3 w-3 ${isPinned ? 'fill-[#f97316]' : ''}`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
