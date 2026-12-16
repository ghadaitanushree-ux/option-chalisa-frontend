import React, { useEffect, useRef, useState } from 'react';
import { CandlestickChart, Maximize2, X } from 'lucide-react';
import {
  ExpiryOption,
  FeedConfig,
  FeedMode,
  LiveConnectionStatus,
  LiveQuoteSnapshot,
  OptionChainRow,
  OptionType,
  TradeSide,
} from '../types/options';
import { FnoInstrument } from '../data/fnoInstruments';
import { ErrorBoundary } from './ErrorBoundary';
import {
  ChartSelectionTarget,
  LiveCandlestickChart,
} from './LiveCandlestickChart';

interface FloatingChartWindowProps {
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  alwaysFullscreen?: boolean;
  onToggleAlwaysFullscreen?: (next: boolean) => void;
  onOpenSettings?: () => void;
  onMinimize: () => void;
  onRestore: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  symbol: string;
  instruments: FnoInstrument[];
  onChangeSymbol: (symbol: string) => void;
  spot: number;
  prevClose: number;
  futPrice: number;
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  onSelectExpiry: (id: string) => void;
  feedMode: FeedMode;
  feedConfig: FeedConfig;
  liveStatus: LiveConnectionStatus;
  chartTarget: ChartSelectionTarget | null;
  onAddLeg: (side: TradeSide, type: OptionType, strike: number, ltp: number) => void;
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  onSyncSymbols?: (symbols: string[]) => void;
}

export const FloatingChartWindow: React.FC<FloatingChartWindowProps> = ({
  isOpen,
  isMinimized,
  isMaximized,
  alwaysFullscreen = false,
  onToggleAlwaysFullscreen,
  onOpenSettings,
  onMinimize,
  onRestore,
  onToggleMaximize,
  onClose,
  symbol,
  instruments,
  onChangeSymbol,
  spot,
  prevClose,
  futPrice,
  chain,
  expiries,
  selectedExpiryId,
  onSelectExpiry,
  feedMode,
  feedConfig,
  liveStatus,
  chartTarget,
  onAddLeg,
  liveQuotesBySymbol,
  onSyncSymbols,
}) => {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragStartRef = useRef<{
    mouseX: number;
    mouseY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (isMaximized || !isOpen) {
      setDragOffset({ x: 0, y: 0 });
    }
  }, [isMaximized, isOpen]);

  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, isMinimized, onClose]);

  const handleStartDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMaximized) return;
    e.preventDefault();
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      origX: dragOffset.x,
      origY: dragOffset.y,
    };

    const handleMove = (moveEvent: MouseEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const dx = moveEvent.clientX - start.mouseX;
      const dy = moveEvent.clientY - start.mouseY;
      setDragOffset({
        x: Math.max(-420, Math.min(420, start.origX + dx)),
        y: Math.max(-140, Math.min(180, start.origY + dy)),
      });
    };

    const handleUp = () => {
      dragStartRef.current = null;
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  if (!isOpen) return null;

  const targetTitle =
    chartTarget?.mode === 'OPTION' && chartTarget.strike !== undefined
      ? `${symbol} ${chartTarget.strike} ${chartTarget.optionType ?? 'CE'}`
      : chartTarget?.mode === 'FUT'
      ? `${symbol} FUT`
      : symbol;

  // Docked Minimized Floating Pill (bottom-left, clear of BasketDrawer and FooterBar)
  if (isMinimized) {
    return (
      <div className="fixed bottom-14 left-4 z-40 flex items-center gap-2 rounded-md border border-blue-500 bg-[#0B66E4] px-3 py-1.5 text-white shadow-xl">
        <button
          type="button"
          onClick={onRestore}
          className="flex items-center gap-2 text-left hover:text-blue-100"
        >
          <CandlestickChart className="h-4 w-4 text-white" />
          <span className="text-xs font-bold">{targetTitle}</span>
          <span className="font-mono text-xs text-blue-100">
            {spot.toFixed(2)}
          </span>
        </button>
        <button
          type="button"
          onClick={onRestore}
          title="Restore Chart Window"
          aria-label="Restore Chart Window"
          className="rounded p-1 text-white/85 hover:bg-white/15 hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Close Chart Window"
          aria-label="Close Chart Window"
          className="rounded p-1 text-white/85 hover:bg-rose-600 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  // Non-blocking floating container: pointer-events-none wrapper ensures Header tabs,
  // MarketStrip, FooterBar, and surrounding Option Chain controls stay 100% clickable!
  return (
    <div
      role="region"
      aria-label="Floating TradingView Chart Window"
      className={`pointer-events-none fixed inset-x-0 z-40 flex justify-center px-2 sm:px-4 ${
        isMaximized
          ? 'top-[54px] bottom-[44px] items-stretch py-1'
          : 'top-[104px] bottom-[48px] items-center'
      }`}
    >
      <div
        style={
          isMaximized
            ? undefined
            : { transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)` }
        }
        className={`pointer-events-auto flex flex-col overflow-hidden rounded-md border border-slate-300 bg-white shadow-[0_18px_48px_rgba(15,23,42,0.22)] transition-[width,height] duration-150 ${
          isMaximized
            ? 'h-full w-full'
            : 'h-[min(700px,100%)] w-[min(1260px,96vw)]'
        }`}
      >
        <ErrorBoundary title="Floating Chart Error" onReset={onClose}>
          <LiveCandlestickChart
            symbol={symbol}
            instruments={instruments}
            onChangeSymbol={onChangeSymbol}
            spot={spot}
            prevClose={prevClose}
            futPrice={futPrice}
            chain={chain}
            expiries={expiries}
            selectedExpiryId={selectedExpiryId}
            onSelectExpiry={onSelectExpiry}
            feedMode={feedMode}
            feedConfig={feedConfig}
            liveStatus={liveStatus}
            chartTarget={chartTarget}
            onAddLeg={onAddLeg}
            liveQuotesBySymbol={liveQuotesBySymbol}
            onSyncSymbols={onSyncSymbols}
            variant="floating"
            windowControls={{
              isMaximized,
              alwaysFullscreen,
              onToggleAlwaysFullscreen,
              onOpenSettings,
              onMinimize,
              onToggleMaximize,
              onClose,
              onStartDrag: handleStartDrag,
            }}
          />
        </ErrorBoundary>
      </div>
    </div>
  );
};
