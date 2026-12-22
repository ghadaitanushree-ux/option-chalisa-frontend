import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  Copy,
  FolderPlus,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  DraftPortfolio,
  ExpiryOption,
  LiveChainSnapshot,
  OptionChainRow,
  OptionType,
  OrderRecord,
  StrategyLeg,
  StrategyMetrics,
  StrategyPresetKey,
  TradingMode,
} from '../types/options';
import { normalizeExpiryToIso } from '../utils/feedParser';
import {
  computeStrategyMetrics,
  getLotSize,
} from '../utils/strategyMath';
import { formatINR, formatSignedINR } from '../utils/formatters';
import {
  SuggestedTrade,
  generateEasyOptionsStrategies,
  generateWizardStrategies,
} from '../utils/tradeGenerators';

function resolveLiveOptionLtp(params: {
  symbol: string;
  expiry?: string;
  strike: number;
  type: OptionType;
  fallbackPrice: number;
  activeSymbol: string;
  activeExpiryId: string;
  activeChain: OptionChainRow[];
  liveChainsByKey?: Record<string, LiveChainSnapshot>;
}): { ltp: number; isLiveMatched: boolean } {
  const targetSym = params.symbol.trim().toUpperCase();
  const activeSym = params.activeSymbol.trim().toUpperCase();
  const targetExpIso = params.expiry ? normalizeExpiryToIso(params.expiry) : '';
  const activeExpIso = params.activeExpiryId
    ? normalizeExpiryToIso(params.activeExpiryId)
    : '';

  const pickRowLtp = (rows: OptionChainRow[]): number | null => {
    const row = rows.find((r) => r.strike === params.strike);
    if (!row) return null;
    const val = params.type === 'CE' ? row.call.ltp : row.put.ltp;
    return Number.isFinite(val) && val >= 0 ? val : null;
  };

  if (
    targetSym === activeSym &&
    (!targetExpIso || !activeExpIso || targetExpIso === activeExpIso)
  ) {
    const activeVal = pickRowLtp(params.activeChain);
    if (activeVal !== null) return { ltp: activeVal, isLiveMatched: true };
  }

  const cache = params.liveChainsByKey || {};
  if (targetExpIso) {
    const exactSnap = cache[`${targetSym}::${targetExpIso}`];
    if (exactSnap && exactSnap.chain.length > 0) {
      const snapVal = pickRowLtp(exactSnap.chain);
      if (snapVal !== null) return { ltp: snapVal, isLiveMatched: true };
    }
  }

  const latestSnap = cache[`${targetSym}::LATEST`];
  if (
    latestSnap &&
    latestSnap.chain.length > 0 &&
    (!targetExpIso || normalizeExpiryToIso(latestSnap.expiry) === targetExpIso)
  ) {
    const snapVal = pickRowLtp(latestSnap.chain);
    if (snapVal !== null) return { ltp: snapVal, isLiveMatched: true };
  }

  return { ltp: params.fallbackPrice, isLiveMatched: false };
}

interface TradeCardsProps {
  trades: SuggestedTrade[];
  onLoadStrategy: (legs: StrategyLeg[]) => void;
  onSaveDraft: (name: string, legs: StrategyLeg[]) => void;
}

const TradeSuggestionGrid: React.FC<TradeCardsProps> = ({
  trades,
  onLoadStrategy,
  onSaveDraft,
}) => {
  const [savedId, setSavedId] = useState<string | null>(null);

  if (trades.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
        No option chain rows loaded. Switch to Mock Simulation or load a JSON snapshot to generate trade ideas.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {trades.map((trade) => {
        const isDebit = trade.metrics.netPremium > 0;
        const isCredit = trade.metrics.netPremium < 0;
        const beText =
          trade.metrics.breakevens.length === 0
            ? '—'
            : trade.metrics.breakevens
                .map((b) =>
                  b.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })
                )
                .join(' · ');

        return (
          <article
            key={trade.id}
            className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-blue-300"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      {trade.name}
                    </h3>
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {trade.tag}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{trade.rationale}</p>
                </div>

                <span
                  className={`shrink-0 rounded-md px-2 py-1 font-mono text-xs font-bold ${
                    trade.metrics.pop >= 50
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  POP {trade.metrics.pop.toFixed(1)}%
                </span>
              </div>

              {/* Legs Summary */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {trade.legs.map((leg) => (
                  <span
                    key={leg.id}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      leg.side === 'BUY'
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-orange-200 bg-orange-50 text-orange-700'
                    }`}
                  >
                    <span>{leg.side === 'BUY' ? 'B' : 'S'}</span>
                    <span>
                      {leg.strike} {leg.type}
                    </span>
                    <span className="text-[10px] opacity-75">
                      @{leg.entryPrice.toFixed(1)}
                    </span>
                  </span>
                ))}
              </div>

              {/* Metrics Strip */}
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-200/80 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-[10px] font-medium text-slate-500">
                    Max Profit
                  </div>
                  <div className="mt-0.5 font-mono font-bold text-emerald-600">
                    {trade.metrics.maxProfit === 'UNLIMITED'
                      ? 'Unlimited'
                      : formatSignedINR(trade.metrics.maxProfit, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium text-slate-500">
                    Max Loss
                  </div>
                  <div className="mt-0.5 font-mono font-bold text-rose-600">
                    {trade.metrics.maxLoss === 'UNLIMITED'
                      ? 'Unlimited'
                      : formatSignedINR(trade.metrics.maxLoss, 2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium text-slate-500">
                    {isDebit ? 'Net Debit' : isCredit ? 'Net Credit' : 'Net Cost'}
                  </div>
                  <div className="mt-0.5 font-mono font-bold text-slate-900">
                    {formatINR(Math.abs(trade.metrics.netPremium), 2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium text-slate-500">
                    Breakeven
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] font-semibold text-slate-800">
                    {beText}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="font-mono text-[11px] text-slate-500">
                At Target:{' '}
                <strong
                  className={
                    trade.expiryPnlAtTarget >= 0
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                  }
                >
                  {formatSignedINR(trade.expiryPnlAtTarget, 2)}
                </strong>{' '}
                · Margin{' '}
                <strong className="text-slate-800">
                  {formatINR(trade.metrics.estimatedMargin)}
                </strong>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveDraft(trade.name, trade.legs);
                    setSavedId(trade.id);
                    window.setTimeout(() => setSavedId(null), 2000);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {savedId === trade.id ? 'Saved!' : 'Save Draft'}
                </button>
                <button
                  type="button"
                  onClick={() => onLoadStrategy(trade.legs)}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <span>Analyse in Builder</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. STRATEGY WIZARD                                                         */
/* -------------------------------------------------------------------------- */

interface StrategyWizardViewProps {
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  onLoadStrategy: (legs: StrategyLeg[]) => void;
  onSaveDraft: (name: string, legs: StrategyLeg[]) => void;
}

export const StrategyWizardView: React.FC<StrategyWizardViewProps> = ({
  symbol,
  spot,
  chain,
  expiries,
  selectedExpiryId,
  onLoadStrategy,
  onSaveDraft,
}) => {
  const [targetSpot, setTargetSpot] = useState<number>(() =>
    Math.round((spot * 1.01) / 10) * 10
  );
  const [targetExpiryId, setTargetExpiryId] = useState<string>(selectedExpiryId);

  useEffect(() => {
    setTargetSpot(Math.round((spot * 1.01) / 10) * 10);
  }, [symbol]);

  useEffect(() => {
    setTargetExpiryId(selectedExpiryId);
  }, [symbol, selectedExpiryId]);

  const targetExpiry =
    expiries.find((e) => e.id === targetExpiryId) || expiries[0];

  const pctMove = spot > 0 ? ((targetSpot - spot) / spot) * 100 : 0;

  const suggestions = useMemo(
    () =>
      generateWizardStrategies(
        chain,
        spot,
        targetSpot,
        targetExpiry,
        0,
        symbol,
        expiries
      ),
    [chain, spot, targetSpot, targetExpiry, symbol, expiries]
  );

  const quickTargets = [-2, -1, 0, 1, 2];

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-blue-600" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Strategy Wizard — Target Based Trade Finder
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Enter your expected {symbol} spot target and expiry to rank spreads by POP, Max Profit, and Risk.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label
                htmlFor="wizard-target-spot"
                className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Target {symbol} Spot
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  id="wizard-target-spot"
                  type="number"
                  step="25"
                  value={targetSpot}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v) && v > 0) setTargetSpot(v);
                  }}
                  className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <span
                  className={`font-mono text-xs font-semibold ${
                    pctMove > 0.35
                      ? 'text-emerald-600'
                      : pctMove < -0.35
                      ? 'text-rose-600'
                      : 'text-slate-600'
                  }`}
                >
                  ({pctMove >= 0 ? '+' : ''}
                  {pctMove.toFixed(2)}%)
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="wizard-expiry"
                className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Target Expiry
              </label>
              <select
                id="wizard-expiry"
                value={targetExpiry.id}
                onChange={(e) => setTargetExpiryId(e.target.value)}
                className="mt-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {expiries.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    {exp.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-medium text-slate-500">
            Quick Targets:
          </span>
          {quickTargets.map((pct) => {
            const val = Math.round((spot * (1 + pct / 100)) / 10) * 10;
            const active = Math.abs(targetSpot - val) <= 10;
            return (
              <button
                key={pct}
                type="button"
                onClick={() => setTargetSpot(val)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {pct === 0 ? 'ATM' : `${pct > 0 ? '+' : ''}${pct}%`} (
                {val.toLocaleString('en-IN')})
              </button>
            );
          })}
        </div>
      </section>

      <TradeSuggestionGrid
        trades={suggestions}
        onLoadStrategy={onLoadStrategy}
        onSaveDraft={onSaveDraft}
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. EXPIRY TRADES                                                           */
/* -------------------------------------------------------------------------- */

interface ExpiryTradesViewProps {
  symbol: string;
  spot: number;
  maxPain: number;
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  onLoadStrategy: (legs: StrategyLeg[]) => void;
  onSaveDraft: (name: string, legs: StrategyLeg[]) => void;
}

export const ExpiryTradesView: React.FC<ExpiryTradesViewProps> = ({
  symbol,
  spot,
  maxPain,
  chain,
  expiries,
  selectedExpiryId,
  onLoadStrategy,
  onSaveDraft,
}) => {
  const sliderStep = spot < 500 ? 5 : spot < 2000 ? 10 : spot < 10000 ? 25 : 50;
  const [predictedClose, setPredictedClose] = useState<number>(
    maxPain > 0 ? maxPain : Math.round(spot / sliderStep) * sliderStep
  );

  useEffect(() => {
    setPredictedClose(
      maxPain > 0 ? maxPain : Math.round(spot / sliderStep) * sliderStep
    );
  }, [symbol, maxPain]);

  const expiry =
    expiries.find((e) => e.id === selectedExpiryId) || expiries[0];

  const trades = useMemo(
    () =>
      generateWizardStrategies(
        chain,
        spot,
        predictedClose,
        expiry,
        expiry.daysToExpiry,
        symbol,
        expiries
      ),
    [chain, spot, predictedClose, expiry, symbol, expiries]
  );

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Expiry Trades — Settlement Pin &amp; Theta Optimizer
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Predict where {symbol} will settle on {expiry.shortLabel} (current Max Pain:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {maxPain.toLocaleString('en-IN')}
              </span>
              ).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPredictedClose(maxPain)}
              className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              Use Max Pain ({maxPain.toLocaleString('en-IN')})
            </button>
            <button
              type="button"
              onClick={() => setPredictedClose(Math.round(spot / sliderStep) * sliderStep)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Pin ATM
            </button>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">Expected Expiry Close</span>
            <span className="font-mono font-bold text-orange-600">
              {predictedClose.toLocaleString('en-IN')}
            </span>
          </div>
          <input
            type="range"
            min={Math.round(spot * 0.96)}
            max={Math.round(spot * 1.04)}
            step={sliderStep}
            value={predictedClose}
            onChange={(e) => setPredictedClose(Number(e.target.value))}
            className="terminal-slider mt-2 w-full"
          />
        </div>
      </section>

      <TradeSuggestionGrid
        trades={trades}
        onLoadStrategy={onLoadStrategy}
        onSaveDraft={onSaveDraft}
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. EASY OPTIONS                                                            */
/* -------------------------------------------------------------------------- */

interface EasyOptionsViewProps {
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  onLoadStrategy: (legs: StrategyLeg[]) => void;
  onSaveDraft: (name: string, legs: StrategyLeg[]) => void;
}

export const EasyOptionsView: React.FC<EasyOptionsViewProps> = ({
  symbol,
  spot,
  chain,
  expiries,
  selectedExpiryId,
  onLoadStrategy,
  onSaveDraft,
}) => {
  const [direction, setDirection] = useState<'UP' | 'DOWN' | 'SIDEWAYS'>('UP');
  const expiry =
    expiries.find((e) => e.id === selectedExpiryId) || expiries[0];

  const trades = useMemo(
    () =>
      generateEasyOptionsStrategies(
        direction,
        chain,
        spot,
        expiry,
        symbol,
        expiries
      ),
    [direction, chain, spot, expiry, symbol, expiries]
  );

  const choices: Array<{
    key: 'UP' | 'DOWN' | 'SIDEWAYS';
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    activeClass: string;
  }> = [
    {
      key: 'UP',
      title: `${symbol} will go UP`,
      subtitle: 'Limited-risk bullish debit & credit spreads',
      icon: <ArrowUpRight className="h-5 w-5 text-emerald-600" />,
      activeClass: 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500',
    },
    {
      key: 'DOWN',
      title: `${symbol} will go DOWN`,
      subtitle: 'Defined-risk bearish put & call spreads',
      icon: <ArrowDownRight className="h-5 w-5 text-rose-600" />,
      activeClass: 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500',
    },
    {
      key: 'SIDEWAYS',
      title: `${symbol} stays SIDEWAYS`,
      subtitle: 'Range-bound Iron Condor & Iron Butterfly',
      icon: <Minus className="h-5 w-5 text-blue-600" />,
      activeClass: 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600',
    },
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Easy Options — Simple Directional Spreads
            </h2>
            <p className="text-xs text-slate-500">
              Pick your market view with 1 click to get capped-risk trades for {expiry.shortLabel}.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600">
            1 Lot = {getLotSize(symbol)} Qty
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {choices.map((c) => {
            const active = direction === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setDirection(c.key)}
                className={`flex items-center gap-3 rounded-lg border p-3.5 text-left transition-all ${
                  active
                    ? c.activeClass
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white">
                  {c.icon}
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {c.title}
                  </div>
                  <div className="text-xs text-slate-500">{c.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <TradeSuggestionGrid
        trades={trades}
        onLoadStrategy={onLoadStrategy}
        onSaveDraft={onSaveDraft}
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. DRAFT PORTFOLIOS                                                        */
/* -------------------------------------------------------------------------- */

interface DraftPortfoliosViewProps {
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
  liveChainsByKey?: Record<string, LiveChainSnapshot>;
  expiries: ExpiryOption[];
  selectedExpiry: ExpiryOption;
  currentLegs: StrategyLeg[];
  drafts: DraftPortfolio[];
  tradingMode?: TradingMode;
  onSaveCurrentAsDraft: (name: string) => void;
  onCreateSampleDraft: (preset: StrategyPresetKey) => void;
  onLoadDraft: (legs: StrategyLeg[]) => void;
  onDeleteDraft: (id: string) => void;
}

export const DraftPortfoliosView: React.FC<DraftPortfoliosViewProps> = ({
  symbol,
  spot,
  chain,
  liveChainsByKey,
  expiries,
  selectedExpiry,
  currentLegs,
  drafts,
  tradingMode = 'virtual',
  onSaveCurrentAsDraft,
  onCreateSampleDraft,
  onLoadDraft,
  onDeleteDraft,
}) => {
  const [draftName, setDraftName] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<'ALL' | TradingMode>(tradingMode);

  useEffect(() => {
    setModeFilter(tradingMode);
  }, [tradingMode]);

  const activeLegsCount = currentLegs.filter((l) => l.enabled).length;
  const virtualCount = useMemo(
    () => drafts.filter((d) => (d.mode ?? 'virtual') === 'virtual').length,
    [drafts]
  );
  const liveCount = useMemo(
    () => drafts.filter((d) => d.mode === 'live').length,
    [drafts]
  );
  const filteredDrafts = useMemo(
    () =>
      modeFilter === 'ALL'
        ? drafts
        : drafts.filter((d) => (d.mode ?? 'virtual') === modeFilter),
    [drafts, modeFilter]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeLegsCount === 0) return;
    const label =
      draftName.trim() ||
      `${symbol} ${selectedExpiry.shortLabel} Draft (${activeLegsCount}L)`;
    onSaveCurrentAsDraft(label);
    setDraftName('');
  };

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900">
                Draft Portfolios — Basket Tracker
              </h2>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  tradingMode === 'live'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                {tradingMode} mode
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Save multi-leg option baskets tagged by {tradingMode.toUpperCase()} mode and track live MTM P&amp;L against the active {symbol} chain.
            </p>
          </div>

          <form onSubmit={handleSave} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={`Name (e.g. ${symbol} Bull Spread)`}
              className="w-56 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={activeLegsCount === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>Save Active Basket ({activeLegsCount}L)</span>
            </button>
          </form>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <span className="text-[11px] font-medium text-slate-500">
            Quick Create Draft:
          </span>
          {(
            [
              ['BULL_CALL_SPREAD', 'Bull Call Spread'],
              ['IRON_CONDOR', 'Iron Condor'],
              ['LONG_STRADDLE', 'Long Straddle'],
              ['SHORT_STRANGLE', 'Short Strangle'],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              onClick={() => onCreateSampleDraft(preset)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
            >
              <Plus className="h-3 w-3" />
              <span>{label}</span>
            </button>
          ))}
          <div
            role="group"
            aria-label="Filter drafts by mode"
            className="ml-auto inline-flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold"
          >
            {(['virtual', 'live', 'ALL'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`rounded px-2.5 py-0.5 transition-colors ${
                  modeFilter === m
                    ? m === 'live'
                      ? 'bg-rose-600 text-white'
                      : m === 'virtual'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m === 'virtual'
                  ? `Virtual (${virtualCount})`
                  : m === 'live'
                  ? `Live (${liveCount})`
                  : `All (${drafts.length})`}
              </button>
            ))}
          </div>
        </div>
      </section>

      {filteredDrafts.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No {modeFilter === 'ALL' ? '' : `${modeFilter.toUpperCase()} `}draft portfolios
          saved yet. Use Quick Create above or add legs in the Strategy Builder and save them here.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredDrafts.map((draft) => {
            const draftSymUpper = draft.symbol.trim().toUpperCase();
            const firstExpIso = draft.legs[0]?.expiry
              ? normalizeExpiryToIso(draft.legs[0].expiry)
              : '';
            const cachedDraftChain =
              draftSymUpper !== symbol.trim().toUpperCase()
                ? (firstExpIso &&
                    liveChainsByKey?.[`${draftSymUpper}::${firstExpIso}`]) ||
                  liveChainsByKey?.[`${draftSymUpper}::LATEST`]
                : undefined;

            const metricsChain = cachedDraftChain?.chain ?? chain;
            const metricsSpot = cachedDraftChain?.spot ?? spot;

            const metrics = computeStrategyMetrics(
              draft.legs,
              metricsChain,
              metricsSpot,
              selectedExpiry.daysToExpiry,
              expiries
            );

            let liveMtm = 0;
            const legRows = draft.legs.map((leg) => {
              const resolved = resolveLiveOptionLtp({
                symbol: leg.symbol,
                expiry: leg.expiry,
                strike: leg.strike,
                type: leg.type,
                fallbackPrice: leg.entryPrice,
                activeSymbol: symbol,
                activeExpiryId: selectedExpiry.id,
                activeChain: chain,
                liveChainsByKey,
              });
              const ltp = resolved.ltp;
              const qty = leg.lots * getLotSize(leg.symbol);
              const sign = leg.side === 'BUY' ? 1 : -1;
              const mtm = sign * (ltp - leg.entryPrice) * qty;
              if (leg.enabled) liveMtm += mtm;
              return { leg, ltp, qty, mtm };
            });

            return (
              <article
                key={draft.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {draft.name}
                        </h3>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                            (draft.mode ?? 'virtual') === 'live'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {draft.mode ?? 'virtual'}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {draft.symbol}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Saved {draft.createdAt} · {draft.legs.length} legs
                      </p>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] font-medium uppercase text-slate-500">
                        Live MTM
                      </div>
                      <div
                        className={`font-mono text-sm font-bold ${
                          liveMtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedINR(liveMtm, 2)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[10px] font-semibold uppercase text-slate-400">
                          <th className="py-1 text-left">Leg</th>
                          <th className="py-1 text-right">Qty</th>
                          <th className="py-1 text-right">Entry</th>
                          <th className="py-1 text-right">LTP</th>
                          <th className="py-1 text-right">MTM</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                        {legRows.map(({ leg, ltp, qty, mtm }) => (
                          <tr key={leg.id}>
                            <td className="py-1.5 font-sans">
                              <span
                                className={`mr-1.5 rounded px-1 py-0.5 text-[10px] font-bold ${
                                  leg.side === 'BUY'
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-orange-50 text-orange-700'
                                }`}
                              >
                                {leg.side === 'BUY' ? 'B' : 'S'}
                              </span>
                              <span className="font-mono font-semibold text-slate-800">
                                {leg.strike} {leg.type}
                              </span>
                            </td>
                            <td className="py-1.5 text-right text-slate-600">
                              {qty}
                            </td>
                            <td className="py-1.5 text-right text-slate-600">
                              {leg.entryPrice.toFixed(2)}
                            </td>
                            <td className="py-1.5 text-right font-semibold text-slate-900">
                              {ltp.toFixed(2)}
                            </td>
                            <td
                              className={`py-1.5 text-right font-semibold ${
                                mtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {formatSignedINR(mtm, 2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-slate-500">
                      MaxP{' '}
                      <strong className="text-emerald-600">
                        {metrics.maxProfit === 'UNLIMITED'
                          ? '∞'
                          : formatSignedINR(metrics.maxProfit, 2)}
                      </strong>
                    </span>
                    <span className="text-slate-500">
                      MaxL{' '}
                      <strong className="text-rose-600">
                        {metrics.maxLoss === 'UNLIMITED'
                          ? '∞'
                          : formatSignedINR(metrics.maxLoss, 2)}
                      </strong>
                    </span>
                    <span className="text-slate-500">
                      POP <strong>{metrics.pop.toFixed(1)}%</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDeleteDraft(draft.id)}
                      aria-label={`Delete ${draft.name}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadDraft(draft.legs)}
                      className="inline-flex items-center gap-1 rounded-md bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600"
                    >
                      <span>Open in Builder</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. MINDFUL TRADING                                                         */
/* -------------------------------------------------------------------------- */

interface MindfulTradingViewProps {
  ordersCount: number;
  metrics: StrategyMetrics;
  hasActiveLegs: boolean;
}

export const MindfulTradingView: React.FC<MindfulTradingViewProps> = ({
  ordersCount,
  metrics,
  hasActiveLegs,
}) => {
  const [maxDailyLoss, setMaxDailyLoss] = useState<number>(15000);
  const [maxTradesPerDay, setMaxTradesPerDay] = useState<number>(6);
  const [killSwitchActive, setKillSwitchActive] = useState<boolean>(false);

  const strategyMaxLossAbs =
    metrics.maxLoss === 'UNLIMITED'
      ? Infinity
      : typeof metrics.maxLoss === 'number' && metrics.maxLoss < 0
      ? Math.abs(metrics.maxLoss)
      : 0;

  const riskExceeded =
    hasActiveLegs &&
    (strategyMaxLossAbs > maxDailyLoss || ordersCount >= maxTradesPerDay);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Mindful Trading — Impulsive Trade Guardrails
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Configure daily risk caps to prevent overtrading and revenge trades during volatile NIFTY sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setKillSwitchActive((p) => !p)}
          className={`rounded-md border px-3 py-1.5 text-xs font-bold transition-colors ${
            killSwitchActive
              ? 'border-rose-300 bg-rose-50 text-rose-700'
              : 'border-emerald-300 bg-emerald-50 text-emerald-700'
          }`}
        >
          {killSwitchActive ? 'Cooldown Lock: ON' : 'Session Discipline: Active'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <label
            htmlFor="daily-max-loss"
            className="text-xs font-semibold text-slate-700"
          >
            Max Daily Risk Limit (₹)
          </label>
          <input
            id="daily-max-loss"
            type="number"
            step="1000"
            value={maxDailyLoss}
            onChange={(e) => setMaxDailyLoss(Math.max(1000, Number(e.target.value) || 0))}
            className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-bold text-slate-900"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Active strategy max loss:{' '}
            <strong className="font-mono text-slate-800">
              {metrics.maxLoss === 'UNLIMITED'
                ? 'Unlimited'
                : formatINR(strategyMaxLossAbs, 2)}
            </strong>
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <label
            htmlFor="max-trades-day"
            className="text-xs font-semibold text-slate-700"
          >
            Max Orders Per Day
          </label>
          <input
            id="max-trades-day"
            type="number"
            min="1"
            max="50"
            value={maxTradesPerDay}
            onChange={(e) => setMaxTradesPerDay(Math.max(1, Number(e.target.value) || 1))}
            className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-bold text-slate-900"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Orders executed this session:{' '}
            <strong className="font-mono text-slate-800">
              {ordersCount} / {maxTradesPerDay}
            </strong>
          </p>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            riskExceeded || killSwitchActive
              ? 'border-amber-300 bg-amber-50'
              : 'border-emerald-200 bg-emerald-50/70'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            {riskExceeded || killSwitchActive ? (
              <ShieldAlert className="h-4 w-4 text-amber-700" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
            )}
            <span>Guardrail Status</span>
          </div>
          <p className="mt-2 text-xs text-slate-700">
            {killSwitchActive
              ? 'Cooldown lock is ON. Step away before placing new option legs.'
              : riskExceeded
              ? 'Warning: Your active strategy risk or order count exceeds your daily guardrail limit.'
              : 'All rules satisfied. Risk and order frequency are within your configured plan.'}
          </p>
        </div>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. LEARN OPTIONS (STRATEGIES + VIDEO CURRICULUM)                           */
/* -------------------------------------------------------------------------- */

interface LearnOptionsViewProps {
  mode: 'STRATEGIES' | 'TRADING';
  onTryPreset: (preset: StrategyPresetKey) => void;
}

const STRATEGY_GUIDES: Array<{
  preset: StrategyPresetKey;
  title: string;
  view: string;
  risk: string;
  summary: string;
}> = [
  {
    preset: 'BULL_CALL_SPREAD',
    title: 'Bull Call Spread',
    view: 'Moderately Bullish',
    risk: 'Capped Risk & Capped Reward',
    summary:
      'Buy an ATM Call and sell an OTM Call of the same expiry to reduce net premium debit and theta drag.',
  },
  {
    preset: 'IRON_CONDOR',
    title: 'Iron Condor',
    view: 'Range-Bound / Neutral',
    risk: 'Defined Risk Credit Spread',
    summary:
      'Combine a Bull Put Spread and Bear Call Spread to collect theta decay when index stays inside wings.',
  },
  {
    preset: 'LONG_STRADDLE',
    title: 'Long Straddle',
    view: 'High Volatility / Breakout',
    risk: 'Limited to Total Debit',
    summary:
      'Buy both ATM Call and ATM Put expecting a sharp directional move or IV spike ahead of events.',
  },
  {
    preset: 'SHORT_STRANGLE',
    title: 'Short Strangle',
    view: 'Low Volatility / Range',
    risk: 'High POP, Uncapped Tail Risk',
    summary:
      'Sell OTM Call and OTM Put to capture time decay across a wide spot range.',
  },
];

const CURRICULUM_LESSONS = [
  {
    module: 'Module 01',
    title: 'Calls, Puts & Moneyness (ITM / ATM / OTM)',
    duration: '14 mins',
    takeaway: 'Understand intrinsic vs time value and why ATM options carry maximum extrinsic decay.',
  },
  {
    module: 'Module 02',
    title: 'Option Greeks: Delta, Theta, Vega & Gamma',
    duration: '22 mins',
    takeaway: 'Manage directional exposure with Delta and use Theta/Vega balance for weekly expiry trades.',
  },
  {
    module: 'Module 03',
    title: 'Reading Open Interest, OI Change & PCR',
    duration: '18 mins',
    takeaway: 'Spot institutional call/put writing walls and Max Pain shifts directly inside the Option Chain.',
  },
  {
    module: 'Module 04',
    title: 'Position Sizing & Margin Efficiency',
    duration: '16 mins',
    takeaway: 'Why hedged spreads cut NSE SPAN margin requirements compared to naked option selling.',
  },
];

export const LearnOptionsView: React.FC<LearnOptionsViewProps> = ({
  mode,
  onTryPreset,
}) => {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <BookOpen className="h-4 w-4 text-blue-600" />
        <h2 className="font-display text-sm font-bold text-slate-900">
          {mode === 'STRATEGIES'
            ? 'Learn Options Strategies — Interactive Playbook'
            : 'Learn Options Trading — Core Modules'}
        </h2>
      </div>

      {mode === 'STRATEGIES' ? (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {STRATEGY_GUIDES.map((guide) => (
            <div
              key={guide.preset}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    {guide.title}
                  </h3>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                    {guide.view}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-medium text-slate-500">
                  {guide.risk}
                </p>
                <p className="mt-2 text-xs text-slate-600">{guide.summary}</p>
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => onTryPreset(guide.preset)}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Try in Strategy Builder</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {CURRICULUM_LESSONS.map((lesson) => (
            <div
              key={lesson.module}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-blue-600">
                <span>{lesson.module}</span>
                <span className="font-mono text-slate-500">{lesson.duration}</span>
              </div>
              <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
                {lesson.title}
              </h3>
              <p className="mt-1.5 text-xs text-slate-600">{lesson.takeaway}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. VERIFIED BY OPTION CHALISA (VERIFIED P&L)                               */
/* -------------------------------------------------------------------------- */

interface VerifiedPnlViewProps {
  symbol: string;
  activeExpiryId?: string;
  chain: OptionChainRow[];
  liveChainsByKey?: Record<string, LiveChainSnapshot>;
  legs: StrategyLeg[];
  orders: OrderRecord[];
}

interface VerifiedPositionRow {
  instrument: string;
  qty: number;
  avg: number;
  ltp: number;
  booked: number;
  unbooked: number;
}

export const VerifiedPnlView: React.FC<VerifiedPnlViewProps> = ({
  symbol,
  activeExpiryId = '',
  chain,
  liveChainsByKey,
  legs,
  orders,
}) => {
  const [copied, setCopied] = useState(false);
  const [publicOnly, setPublicOnly] = useState(true);

  const groupedSymbols = useMemo(() => {
    const activeLegs = legs.filter((l) => l.enabled);

    if (activeLegs.length > 0 || orders.length > 0) {
      const byUnderlying = new Map<string, VerifiedPositionRow[]>();

      for (const leg of activeLegs) {
        const sym = leg.symbol.trim().toUpperCase();
        const resolved = resolveLiveOptionLtp({
          symbol: sym,
          expiry: leg.expiry,
          strike: leg.strike,
          type: leg.type,
          fallbackPrice: leg.entryPrice,
          activeSymbol: symbol,
          activeExpiryId,
          activeChain: chain,
          liveChainsByKey,
        });
        const qty = leg.lots * getLotSize(sym) * (leg.side === 'BUY' ? 1 : -1);
        const unbooked = (resolved.ltp - leg.entryPrice) * qty;
        const list = byUnderlying.get(sym) ?? [];
        list.push({
          instrument: `${sym} ${leg.strike} ${leg.type} (Open)`,
          qty,
          avg: leg.entryPrice,
          ltp: resolved.ltp,
          booked: 0,
          unbooked: Number(unbooked.toFixed(2)),
        });
        byUnderlying.set(sym, list);
      }

      for (const ord of orders) {
        const sym = ord.symbol.trim().toUpperCase();
        const resolved = resolveLiveOptionLtp({
          symbol: sym,
          expiry: ord.expiry,
          strike: ord.strike,
          type: ord.type,
          fallbackPrice: ord.price,
          activeSymbol: symbol,
          activeExpiryId,
          activeChain: chain,
          liveChainsByKey,
        });
        const qty = ord.lots * getLotSize(sym) * (ord.side === 'BUY' ? 1 : -1);
        const unbooked = (resolved.ltp - ord.price) * qty;
        const list = byUnderlying.get(sym) ?? [];
        list.push({
          instrument: `${sym} ${ord.strike} ${ord.type} (${ord.timestamp})`,
          qty,
          avg: ord.price,
          ltp: resolved.ltp,
          booked: 0,
          unbooked: Number(unbooked.toFixed(2)),
        });
        byUnderlying.set(sym, list);
      }

      return Array.from(byUnderlying.entries()).map(([underlying, rows]) => ({
        underlying,
        rows,
      }));
    }

    // Fallback showcase when session has no legs or executed orders yet
    return [
      {
        underlying: 'NIFTY',
        rows: [
          {
            instrument: 'NIFTY 25350 CE',
            qty: 130,
            avg: 148.5,
            ltp: 162.8,
            booked: 2450.0,
            unbooked: 1859.0,
          },
          {
            instrument: 'NIFTY 25200 PE',
            qty: -130,
            avg: 112.4,
            ltp: 84.15,
            booked: 0,
            unbooked: 3672.5,
          },
        ],
      },
      {
        underlying: 'BANKNIFTY',
        rows: [
          {
            instrument: 'BANKNIFTY 52200 CE',
            qty: -60,
            avg: 342.0,
            ltp: 298.5,
            booked: 4120.0,
            unbooked: 2610.0,
          },
        ],
      },
    ];
  }, [chain, activeExpiryId, liveChainsByKey, legs, orders, symbol]);

  const totals = useMemo(() => {
    let booked = 0;
    let unbooked = 0;
    let totalRows = 0;
    let winners = 0;

    for (const g of groupedSymbols) {
      for (const r of g.rows) {
        booked += r.booked;
        unbooked += r.unbooked;
        totalRows += 1;
        if (r.booked + r.unbooked >= 0) winners += 1;
      }
    }
    return {
      booked,
      unbooked,
      total: booked + unbooked,
      winRate: totalRows > 0 ? Math.round((winners / totalRows) * 100) : 0,
    };
  }, [groupedSymbols]);

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}/?verified=tg-nifty-fno`;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(shareUrl);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-4">
      {/* Verified Header Summary Card */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200">
              <Award className="h-5 w-5 text-emerald-600" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Verified P&amp;L
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  <Check className="h-3 w-3" />
                  Verified By Option Chalisa
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Trilochan Ghadai · NSE F&amp;O Analytics · {orders.length} session orders logged
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPublicOnly((p) => !p)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {publicOnly ? 'Public View: ON' : 'Public View: OFF'}
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Link Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Share Verified P&amp;L</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">
              Total P&amp;L
            </div>
            <div
              className={`mt-1 font-mono text-lg font-bold ${
                totals.total >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(totals.total, 2)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">
              Booked (Realized)
            </div>
            <div
              className={`mt-1 font-mono text-base font-bold ${
                totals.booked >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(totals.booked, 2)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">
              Unbooked (Unrealized)
            </div>
            <div
              className={`mt-1 font-mono text-base font-bold ${
                totals.unbooked >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedINR(totals.unbooked, 2)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-[11px] font-medium text-slate-500">
              Win Rate
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-base font-bold text-slate-900">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <span>{totals.winRate}%</span>
            </div>
          </div>
        </div>
      </section>

      {/* Grouped Symbol-Wise Breakdown */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Grouped Symbol-Wise P&amp;L Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">
                  Symbol / Instrument
                </th>
                <th className="px-4 py-2.5 text-right font-semibold">Qty</th>
                <th className="px-4 py-2.5 text-right font-semibold">Avg</th>
                <th className="px-4 py-2.5 text-right font-semibold">LTP</th>
                <th className="px-4 py-2.5 text-right font-semibold">Booked</th>
                <th className="px-4 py-2.5 text-right font-semibold">Unbooked</th>
                <th className="px-4 py-2.5 text-right font-semibold">P&amp;L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 font-mono">
              {groupedSymbols.map((group) => {
                const groupBooked = group.rows.reduce((s, r) => s + r.booked, 0);
                const groupUnbooked = group.rows.reduce((s, r) => s + r.unbooked, 0);
                const groupTotal = groupBooked + groupUnbooked;

                return (
                  <React.Fragment key={group.underlying}>
                    <tr className="bg-slate-100/75 font-sans">
                      <td
                        colSpan={4}
                        className="px-4 py-2 text-xs font-bold text-slate-900"
                      >
                        {group.underlying}{' '}
                        <span className="ml-1 font-mono text-[11px] font-normal text-slate-500">
                          (1 Lot = {getLotSize(group.underlying)} Qty)
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono text-xs font-semibold ${
                          groupBooked >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedINR(groupBooked, 2)}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono text-xs font-semibold ${
                          groupUnbooked >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedINR(groupUnbooked, 2)}
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-mono text-xs font-bold ${
                          groupTotal >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedINR(groupTotal, 2)}
                      </td>
                    </tr>

                    {group.rows.map((r, idx) => {
                      const totalRowPnl = r.booked + r.unbooked;
                      return (
                        <tr
                          key={`${group.underlying}-${r.instrument}-${idx}`}
                          className="hover:bg-slate-50"
                        >
                          <td className="px-4 py-2.5 pl-7 font-sans font-medium text-slate-800">
                            {r.instrument}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-semibold ${
                              r.qty >= 0 ? 'text-blue-700' : 'text-orange-700'
                            }`}
                          >
                            {r.qty > 0 ? `+${r.qty}` : r.qty}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-600">
                            {r.avg.toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                            {r.ltp.toFixed(2)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right ${
                              r.booked >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {formatSignedINR(r.booked, 2)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right ${
                              r.unbooked >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {formatSignedINR(r.unbooked, 2)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-bold ${
                              totalRowPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {formatSignedINR(totalRowPnl, 2)}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
