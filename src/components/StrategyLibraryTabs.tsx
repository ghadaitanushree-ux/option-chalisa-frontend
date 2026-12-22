import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  FolderPlus,
  Layers,
  Trash2,
} from 'lucide-react';
import {
  DraftPortfolio,
  ExpiryOption,
  OptionChainRow,
  OrderRecord,
  StrategyLeg,
  TradingMode,
} from '../types/options';
import { getATMStrike, getLotSize } from '../utils/strategyMath';
import { formatSignedINR } from '../utils/formatters';

export type BuilderLibraryTab =
  | 'READY_MADE'
  | 'POSITIONS'
  | 'SAVED'
  | 'DRAFTS';

type SentimentCategory = 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'OTHERS';

interface ReadyMadeLegSpec {
  side: 'BUY' | 'SELL';
  type: 'CE' | 'PE';
  offsetSteps: number;
  lots?: number;
  nextExpiry?: boolean;
}

interface ReadyMadeStrategyDef {
  id: string;
  name: string;
  category: SentimentCategory;
  legs: ReadyMadeLegSpec[];
  /** Relative payoff points normalized in [-1..1] for crisp mini SVG rendering */
  curve: Array<[number, number]>;
}

export interface SavedStrategyItem {
  id: string;
  name: string;
  symbol: string;
  createdAt: string;
  legs: StrategyLeg[];
}

export const READY_MADE_STRATEGIES: ReadyMadeStrategyDef[] = [
  // Bullish
  {
    id: 'buy-call',
    name: 'Buy Call',
    category: 'BULLISH',
    legs: [{ side: 'BUY', type: 'CE', offsetSteps: 0 }],
    curve: [
      [0, -0.4],
      [0.45, -0.4],
      [1, 0.85],
    ],
  },
  {
    id: 'sell-put',
    name: 'Sell Put',
    category: 'BULLISH',
    legs: [{ side: 'SELL', type: 'PE', offsetSteps: 0 }],
    curve: [
      [0, -0.85],
      [0.55, 0.45],
      [1, 0.45],
    ],
  },
  {
    id: 'bull-call-spread',
    name: 'Bull Call Spread',
    category: 'BULLISH',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0 },
      { side: 'SELL', type: 'CE', offsetSteps: 2 },
    ],
    curve: [
      [0, -0.45],
      [0.35, -0.45],
      [0.68, 0.55],
      [1, 0.55],
    ],
  },
  {
    id: 'bull-put-spread',
    name: 'Bull Put Spread',
    category: 'BULLISH',
    legs: [
      { side: 'SELL', type: 'PE', offsetSteps: 0 },
      { side: 'BUY', type: 'PE', offsetSteps: -2 },
    ],
    curve: [
      [0, -0.55],
      [0.32, -0.55],
      [0.65, 0.45],
      [1, 0.45],
    ],
  },
  {
    id: 'call-ratio-back',
    name: 'Call Ratio Back Spread',
    category: 'BULLISH',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: 0, lots: 1 },
      { side: 'BUY', type: 'CE', offsetSteps: 2, lots: 2 },
    ],
    curve: [
      [0, 0.12],
      [0.3, 0.12],
      [0.55, -0.55],
      [1, 0.85],
    ],
  },
  {
    id: 'long-calendar-call',
    name: 'Long Calendar with Calls',
    category: 'BULLISH',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: 1 },
      { side: 'BUY', type: 'CE', offsetSteps: 1, nextExpiry: true },
    ],
    curve: [
      [0, -0.38],
      [0.25, -0.2],
      [0.5, 0.65],
      [0.75, -0.2],
      [1, -0.38],
    ],
  },
  {
    id: 'bull-condor',
    name: 'Bull Condor',
    category: 'BULLISH',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0 },
      { side: 'SELL', type: 'CE', offsetSteps: 1 },
      { side: 'SELL', type: 'CE', offsetSteps: 3 },
      { side: 'BUY', type: 'CE', offsetSteps: 4 },
    ],
    curve: [
      [0, -0.35],
      [0.24, -0.35],
      [0.38, 0.55],
      [0.62, 0.55],
      [0.76, -0.35],
      [1, -0.35],
    ],
  },
  {
    id: 'bull-butterfly',
    name: 'Bull Butterfly',
    category: 'BULLISH',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0, lots: 1 },
      { side: 'SELL', type: 'CE', offsetSteps: 2, lots: 2 },
      { side: 'BUY', type: 'CE', offsetSteps: 4, lots: 1 },
    ],
    curve: [
      [0, -0.35],
      [0.3, -0.35],
      [0.5, 0.85],
      [0.7, -0.35],
      [1, -0.35],
    ],
  },
  {
    id: 'range-forward',
    name: 'Range Forward',
    category: 'BULLISH',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 2 },
      { side: 'SELL', type: 'PE', offsetSteps: -2 },
    ],
    curve: [
      [0, -0.7],
      [0.35, -0.05],
      [0.65, 0.05],
      [1, 0.7],
    ],
  },
  {
    id: 'long-synthetic-future',
    name: 'Long Synthetic Future',
    category: 'BULLISH',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0 },
      { side: 'SELL', type: 'PE', offsetSteps: 0 },
    ],
    curve: [
      [0, -0.85],
      [0.5, 0],
      [1, 0.85],
    ],
  },

  // Bearish
  {
    id: 'buy-put',
    name: 'Buy Put',
    category: 'BEARISH',
    legs: [{ side: 'BUY', type: 'PE', offsetSteps: 0 }],
    curve: [
      [0, 0.85],
      [0.55, -0.4],
      [1, -0.4],
    ],
  },
  {
    id: 'sell-call',
    name: 'Sell Call',
    category: 'BEARISH',
    legs: [{ side: 'SELL', type: 'CE', offsetSteps: 0 }],
    curve: [
      [0, 0.45],
      [0.45, 0.45],
      [1, -0.85],
    ],
  },
  {
    id: 'bear-put-spread',
    name: 'Bear Put Spread',
    category: 'BEARISH',
    legs: [
      { side: 'BUY', type: 'PE', offsetSteps: 0 },
      { side: 'SELL', type: 'PE', offsetSteps: -2 },
    ],
    curve: [
      [0, 0.55],
      [0.32, 0.55],
      [0.65, -0.45],
      [1, -0.45],
    ],
  },
  {
    id: 'bear-call-spread',
    name: 'Bear Call Spread',
    category: 'BEARISH',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: 0 },
      { side: 'BUY', type: 'CE', offsetSteps: 2 },
    ],
    curve: [
      [0, 0.45],
      [0.35, 0.45],
      [0.68, -0.55],
      [1, -0.55],
    ],
  },
  {
    id: 'put-ratio-back',
    name: 'Put Ratio Back Spread',
    category: 'BEARISH',
    legs: [
      { side: 'SELL', type: 'PE', offsetSteps: 0, lots: 1 },
      { side: 'BUY', type: 'PE', offsetSteps: -2, lots: 2 },
    ],
    curve: [
      [0, 0.85],
      [0.45, -0.55],
      [0.7, 0.12],
      [1, 0.12],
    ],
  },
  {
    id: 'long-calendar-put',
    name: 'Long Calendar with Puts',
    category: 'BEARISH',
    legs: [
      { side: 'SELL', type: 'PE', offsetSteps: -1 },
      { side: 'BUY', type: 'PE', offsetSteps: -1, nextExpiry: true },
    ],
    curve: [
      [0, -0.38],
      [0.25, -0.2],
      [0.5, 0.65],
      [0.75, -0.2],
      [1, -0.38],
    ],
  },
  {
    id: 'bear-condor',
    name: 'Bear Condor',
    category: 'BEARISH',
    legs: [
      { side: 'BUY', type: 'PE', offsetSteps: 0 },
      { side: 'SELL', type: 'PE', offsetSteps: -1 },
      { side: 'SELL', type: 'PE', offsetSteps: -3 },
      { side: 'BUY', type: 'PE', offsetSteps: -4 },
    ],
    curve: [
      [0, -0.35],
      [0.24, -0.35],
      [0.38, 0.55],
      [0.62, 0.55],
      [0.76, -0.35],
      [1, -0.35],
    ],
  },
  {
    id: 'short-synthetic-future',
    name: 'Short Synthetic Future',
    category: 'BEARISH',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: 0 },
      { side: 'BUY', type: 'PE', offsetSteps: 0 },
    ],
    curve: [
      [0, 0.85],
      [0.5, 0],
      [1, -0.85],
    ],
  },

  // Neutral
  {
    id: 'short-straddle',
    name: 'Short Straddle',
    category: 'NEUTRAL',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: 0 },
      { side: 'SELL', type: 'PE', offsetSteps: 0 },
    ],
    curve: [
      [0, -0.85],
      [0.5, 0.65],
      [1, -0.85],
    ],
  },
  {
    id: 'short-strangle',
    name: 'Short Strangle',
    category: 'NEUTRAL',
    legs: [
      { side: 'SELL', type: 'PE', offsetSteps: -2 },
      { side: 'SELL', type: 'CE', offsetSteps: 2 },
    ],
    curve: [
      [0, -0.75],
      [0.3, 0.5],
      [0.7, 0.5],
      [1, -0.75],
    ],
  },
  {
    id: 'iron-condor',
    name: 'Iron Condor',
    category: 'NEUTRAL',
    legs: [
      { side: 'BUY', type: 'PE', offsetSteps: -4 },
      { side: 'SELL', type: 'PE', offsetSteps: -2 },
      { side: 'SELL', type: 'CE', offsetSteps: 2 },
      { side: 'BUY', type: 'CE', offsetSteps: 4 },
    ],
    curve: [
      [0, -0.45],
      [0.2, -0.45],
      [0.35, 0.5],
      [0.65, 0.5],
      [0.8, -0.45],
      [1, -0.45],
    ],
  },
  {
    id: 'iron-butterfly',
    name: 'Iron Butterfly',
    category: 'NEUTRAL',
    legs: [
      { side: 'BUY', type: 'PE', offsetSteps: -3 },
      { side: 'SELL', type: 'PE', offsetSteps: 0 },
      { side: 'SELL', type: 'CE', offsetSteps: 0 },
      { side: 'BUY', type: 'CE', offsetSteps: 3 },
    ],
    curve: [
      [0, -0.45],
      [0.26, -0.45],
      [0.5, 0.72],
      [0.74, -0.45],
      [1, -0.45],
    ],
  },
  {
    id: 'long-straddle',
    name: 'Long Straddle',
    category: 'NEUTRAL',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0 },
      { side: 'BUY', type: 'PE', offsetSteps: 0 },
    ],
    curve: [
      [0, 0.85],
      [0.5, -0.55],
      [1, 0.85],
    ],
  },
  {
    id: 'long-strangle',
    name: 'Long Strangle',
    category: 'NEUTRAL',
    legs: [
      { side: 'BUY', type: 'PE', offsetSteps: -2 },
      { side: 'BUY', type: 'CE', offsetSteps: 2 },
    ],
    curve: [
      [0, 0.75],
      [0.3, -0.45],
      [0.7, -0.45],
      [1, 0.75],
    ],
  },
  {
    id: 'call-butterfly',
    name: 'Call Butterfly',
    category: 'NEUTRAL',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: -2, lots: 1 },
      { side: 'SELL', type: 'CE', offsetSteps: 0, lots: 2 },
      { side: 'BUY', type: 'CE', offsetSteps: 2, lots: 1 },
    ],
    curve: [
      [0, -0.35],
      [0.28, -0.35],
      [0.5, 0.8],
      [0.72, -0.35],
      [1, -0.35],
    ],
  },
  {
    id: 'put-butterfly',
    name: 'Put Butterfly',
    category: 'NEUTRAL',
    legs: [
      { side: 'BUY', type: 'PE', offsetSteps: -2, lots: 1 },
      { side: 'SELL', type: 'PE', offsetSteps: 0, lots: 2 },
      { side: 'BUY', type: 'PE', offsetSteps: 2, lots: 1 },
    ],
    curve: [
      [0, -0.35],
      [0.28, -0.35],
      [0.5, 0.8],
      [0.72, -0.35],
      [1, -0.35],
    ],
  },

  // Others
  {
    id: 'strip',
    name: 'Strip',
    category: 'OTHERS',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0, lots: 1 },
      { side: 'BUY', type: 'PE', offsetSteps: 0, lots: 2 },
    ],
    curve: [
      [0, 0.9],
      [0.5, -0.5],
      [1, 0.45],
    ],
  },
  {
    id: 'strap',
    name: 'Strap',
    category: 'OTHERS',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: 0, lots: 2 },
      { side: 'BUY', type: 'PE', offsetSteps: 0, lots: 1 },
    ],
    curve: [
      [0, 0.45],
      [0.5, -0.5],
      [1, 0.9],
    ],
  },
  {
    id: 'long-guts',
    name: 'Long Guts',
    category: 'OTHERS',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: -2 },
      { side: 'BUY', type: 'PE', offsetSteps: 2 },
    ],
    curve: [
      [0, 0.85],
      [0.3, -0.45],
      [0.7, -0.45],
      [1, 0.85],
    ],
  },
  {
    id: 'short-guts',
    name: 'Short Guts',
    category: 'OTHERS',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: -2 },
      { side: 'SELL', type: 'PE', offsetSteps: 2 },
    ],
    curve: [
      [0, -0.85],
      [0.3, 0.45],
      [0.7, 0.45],
      [1, -0.85],
    ],
  },
  {
    id: 'box-spread',
    name: 'Box Spread',
    category: 'OTHERS',
    legs: [
      { side: 'BUY', type: 'CE', offsetSteps: -1 },
      { side: 'SELL', type: 'CE', offsetSteps: 1 },
      { side: 'BUY', type: 'PE', offsetSteps: 1 },
      { side: 'SELL', type: 'PE', offsetSteps: -1 },
    ],
    curve: [
      [0, 0.3],
      [1, 0.3],
    ],
  },
  {
    id: 'call-back-spread',
    name: 'Call Back Spread',
    category: 'OTHERS',
    legs: [
      { side: 'SELL', type: 'CE', offsetSteps: -1, lots: 1 },
      { side: 'BUY', type: 'CE', offsetSteps: 1, lots: 2 },
    ],
    curve: [
      [0, 0.15],
      [0.35, 0.15],
      [0.55, -0.5],
      [1, 0.85],
    ],
  },
];

const MiniPayoffSvg: React.FC<{ curve: Array<[number, number]>; uid: string }> = ({
  curve,
  uid,
}) => {
  const w = 68;
  const h = 38;
  const padX = 6;
  const padY = 5;
  const zeroY = h / 2;

  const toX = (nx: number) => padX + nx * (w - padX * 2);
  const toY = (ny: number) => zeroY - ny * (h / 2 - padY);

  // Split path segments exactly at y=0 so profit is green and loss is red
  const segments: Array<{ d: string; positive: boolean }> = [];
  for (let i = 0; i < curve.length - 1; i++) {
    const [x1, y1] = curve[i];
    const [x2, y2] = curve[i + 1];
    if ((y1 >= 0 && y2 >= 0) || (y1 <= 0 && y2 <= 0)) {
      segments.push({
        d: `M ${toX(x1).toFixed(1)} ${toY(y1).toFixed(1)} L ${toX(x2).toFixed(1)} ${toY(y2).toFixed(1)}`,
        positive: y1 + y2 >= 0,
      });
    } else {
      const t = (0 - y1) / (y2 - y1);
      const xm = x1 + t * (x2 - x1);
      segments.push({
        d: `M ${toX(x1).toFixed(1)} ${toY(y1).toFixed(1)} L ${toX(xm).toFixed(1)} ${zeroY.toFixed(1)}`,
        positive: y1 >= 0,
      });
      segments.push({
        d: `M ${toX(xm).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(x2).toFixed(1)} ${toY(y2).toFixed(1)}`,
        positive: y2 >= 0,
      });
    }
  }

  return (
    <svg
      key={uid}
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="mx-auto block"
    >
      <line
        x1={padX}
        y1={zeroY}
        x2={w - padX}
        y2={zeroY}
        stroke="#CBD5E1"
        strokeWidth={1}
        strokeDasharray="2.5 2.5"
      />
      {segments.map((seg, idx) => (
        <path
          key={idx}
          d={seg.d}
          fill="none"
          stroke={seg.positive ? '#16A34A' : '#DC2626'}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
};

interface StrategyLibraryTabsProps {
  activeTab: BuilderLibraryTab;
  onChangeTab: (tab: BuilderLibraryTab) => void;
  tradingMode?: TradingMode;
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  currentLegs: StrategyLeg[];
  orders: OrderRecord[];
  savedStrategies: SavedStrategyItem[];
  drafts: DraftPortfolio[];
  onLoadStrategy: (legs: StrategyLeg[]) => void;
  onSaveStrategy: (name: string) => void;
  onDeleteSavedStrategy: (id: string) => void;
  onSaveDraft: (name: string, legs: StrategyLeg[]) => void;
  onDeleteDraft?: (id: string) => void;
  onLearnStrategies?: () => void;
}

export const StrategyLibraryTabs: React.FC<StrategyLibraryTabsProps> = ({
  activeTab,
  onChangeTab,
  tradingMode = 'virtual',
  symbol,
  spot,
  chain,
  expiries,
  selectedExpiryId,
  currentLegs,
  orders,
  savedStrategies,
  drafts,
  onLoadStrategy,
  onSaveStrategy,
  onDeleteSavedStrategy,
  onSaveDraft,
  onDeleteDraft,
  onLearnStrategies,
}) => {
  const [sentiment, setSentiment] = useState<SentimentCategory>('BULLISH');
  const [readyExpiryId, setReadyExpiryId] = useState<string>(selectedExpiryId);
  const [saveName, setSaveName] = useState('');
  const [draftName, setDraftName] = useState('');

  const modeOrders = useMemo(
    () => orders.filter((o) => (o.mode ?? 'virtual') === tradingMode),
    [orders, tradingMode]
  );

  const modeDrafts = useMemo(
    () => drafts.filter((d) => (d.mode ?? 'virtual') === tradingMode),
    [drafts, tradingMode]
  );

  const effectiveReadyExpiryId = useMemo(() => {
    if (expiries.some((e) => e.id === readyExpiryId)) return readyExpiryId;
    return selectedExpiryId || expiries[0]?.id || '';
  }, [expiries, readyExpiryId, selectedExpiryId]);

  const strikeStep = useMemo(() => {
    if (chain.length >= 2) {
      const diff = Math.abs(chain[1].strike - chain[0].strike);
      if (diff > 0 && Number.isFinite(diff)) return diff;
    }
    if (spot >= 40000) return 100;
    if (spot >= 10000) return 50;
    if (spot >= 2000) return 25;
    if (spot >= 500) return 10;
    return 5;
  }, [chain, spot]);

  const filteredStrategies = useMemo(
    () => READY_MADE_STRATEGIES.filter((s) => s.category === sentiment),
    [sentiment]
  );

  const handleSelectReadyMade = (def: ReadyMadeStrategyDef) => {
    if (chain.length === 0) return;
    const atm = getATMStrike(spot, chain);
    const activeExpIdx = Math.max(
      0,
      expiries.findIndex((e) => e.id === effectiveReadyExpiryId)
    );
    const activeExpiry = expiries[activeExpIdx]?.id || selectedExpiryId;
    const nextExpiry =
      expiries[Math.min(activeExpIdx + 1, Math.max(0, expiries.length - 1))]?.id ||
      activeExpiry;

    const findClosestRow = (targetStrike: number) =>
      chain.reduce((prev, curr) =>
        Math.abs(curr.strike - targetStrike) < Math.abs(prev.strike - targetStrike)
          ? curr
          : prev
      );

    const builtLegs: StrategyLeg[] = def.legs.map((spec, idx) => {
      const row = findClosestRow(atm + spec.offsetSteps * strikeStep);
      const quote = spec.type === 'CE' ? row.call : row.put;
      return {
        id: `rm-${def.id}-${Date.now()}-${idx}`,
        symbol,
        side: spec.side,
        type: spec.type,
        strike: row.strike,
        expiry: spec.nextExpiry ? nextExpiry : activeExpiry,
        lots: spec.lots ?? 1,
        entryPrice: quote.ltp > 0 ? quote.ltp : 10,
        enabled: true,
      };
    });

    onLoadStrategy(builtLegs);
  };

  const handleLoadOrderAsLeg = (ord: OrderRecord) => {
    onLoadStrategy([
      {
        id: `pos-leg-${Date.now()}`,
        symbol: ord.symbol,
        side: ord.side,
        type: ord.type,
        strike: ord.strike,
        expiry: ord.expiry || selectedExpiryId,
        lots: ord.lots,
        entryPrice: ord.price,
        enabled: true,
      },
    ]);
  };

  const handleLoadAllOrders = () => {
    if (modeOrders.length === 0) return;
    onLoadStrategy(
      modeOrders.map((ord, idx) => ({
        id: `pos-leg-${Date.now()}-${idx}`,
        symbol: ord.symbol,
        side: ord.side,
        type: ord.type,
        strike: ord.strike,
        expiry: ord.expiry || selectedExpiryId,
        lots: ord.lots,
        entryPrice: ord.price,
        enabled: true,
      }))
    );
  };

  const getOrderMtm = (ord: OrderRecord): { ltp: number; mtm: number } => {
    const row = chain.find((r) => r.strike === ord.strike);
    const live =
      ord.symbol === symbol && row
        ? ord.type === 'CE'
          ? row.call.ltp
          : row.put.ltp
        : ord.price;
    const qty = Math.max(1, ord.lots) * getLotSize(ord.symbol);
    const perUnit = ord.side === 'BUY' ? live - ord.price : ord.price - live;
    return { ltp: live, mtm: perUnit * qty };
  };

  const tabs: Array<{
    key: BuilderLibraryTab;
    label: string;
    count?: number;
  }> = [
    { key: 'READY_MADE', label: 'Ready-made' },
    { key: 'POSITIONS', label: 'Positions', count: modeOrders.length || undefined },
    {
      key: 'SAVED',
      label: 'Saved Strategies',
      count: savedStrategies.length || undefined,
    },
    {
      key: 'DRAFTS',
      label: 'Draft Portfolios',
      count: modeDrafts.length || undefined,
    },
  ];

  return (
    <div className="border-t border-slate-200 bg-white">
      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Strategy Library"
        className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 px-3"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeTab(tab.key)}
              className={`relative shrink-0 whitespace-nowrap px-2.5 py-2.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'text-blue-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`ml-1 rounded px-1 py-0.5 font-mono text-[10px] ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1 bottom-0 h-0.5 rounded-t bg-blue-600"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="p-3.5">
        {activeTab === 'READY_MADE' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500">
                Please click on a ready-made strategy to load it
              </span>
              {onLearnStrategies && (
                <button
                  type="button"
                  onClick={onLearnStrategies}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Learn Options Strategies</span>
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['BULLISH', 'Bullish'],
                    ['BEARISH', 'Bearish'],
                    ['NEUTRAL', 'Neutral'],
                    ['OTHERS', 'Others'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSentiment(key)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      sentiment === key
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-medium text-slate-500">
                  Expiry
                </span>
                <select
                  aria-label="Ready-made strategy expiry"
                  value={effectiveReadyExpiryId}
                  onChange={(e) => setReadyExpiryId(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  {expiries.map((exp) => (
                    <option key={exp.id} value={exp.id}>
                      {exp.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {filteredStrategies.map((def) => (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => handleSelectReadyMade(def)}
                  className="group flex flex-col items-center justify-between rounded-lg border border-slate-200 bg-white px-2 py-2.5 text-center transition-all hover:border-blue-400 hover:bg-blue-50/40 hover:shadow-xs"
                >
                  <MiniPayoffSvg curve={def.curve} uid={def.id} />
                  <span className="mt-1.5 text-[11px] font-medium leading-tight text-slate-700 group-hover:text-blue-700">
                    {def.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'POSITIONS' && (
          <div>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Layers
                  className={`h-3.5 w-3.5 ${
                    tradingMode === 'live' ? 'text-rose-600' : 'text-blue-600'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {tradingMode === 'live' ? 'Live Broker Positions' : 'Paper Positions'} (
                  {modeOrders.length})
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    tradingMode === 'live'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {tradingMode}
                </span>
              </span>
              {modeOrders.length > 0 && (
                <button
                  type="button"
                  onClick={handleLoadAllOrders}
                  className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  Load All
                </button>
              )}
            </div>

            {modeOrders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                No {tradingMode === 'live' ? 'live broker' : 'virtual paper'} positions
                yet. Click{' '}
                <strong
                  className={tradingMode === 'live' ? 'text-rose-600' : 'text-blue-600'}
                >
                  {tradingMode === 'live' ? 'Trade All (LIVE)' : 'Trade All'}
                </strong>{' '}
                above to execute active legs.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {modeOrders.map((ord) => {
                  const { ltp, mtm } = getOrderMtm(ord);
                  const ordMode = ord.mode ?? 'virtual';
                  const expLabel =
                    expiries.find((e) => e.id === ord.expiry)?.shortLabel ||
                    ord.expiry ||
                    '—';
                  return (
                    <div
                      key={ord.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                            ordMode === 'live'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {ordMode}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            ord.side === 'BUY'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-orange-50 text-orange-700'
                          }`}
                        >
                          {ord.side}
                        </span>
                        <span className="font-mono font-semibold text-slate-900">
                          {ord.symbol} {ord.strike} {ord.type}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {expLabel} · {ord.lots}L
                        </span>
                        {(ord.status === 'REJECTED' || ord.status === 'FAILED') && (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                            {ord.status}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 font-mono text-[11px]">
                        <span className="text-slate-500">
                          @{ord.price.toFixed(1)} → {ltp.toFixed(1)}
                        </span>
                        <span
                          className={`font-semibold ${
                            mtm >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {formatSignedINR(mtm, 0)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleLoadOrderAsLeg(ord)}
                          className="font-sans text-[11px] font-semibold text-blue-600 hover:underline"
                        >
                          Load
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'SAVED' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (currentLegs.length === 0) return;
                const label =
                  saveName.trim() ||
                  `${symbol} Strategy #${savedStrategies.length + 1}`;
                onSaveStrategy(label);
                setSaveName('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder={`Save current legs as "${symbol} Strategy #${savedStrategies.length + 1}"`}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={currentLegs.length === 0}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save</span>
              </button>
            </form>

            {savedStrategies.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                No saved strategies yet. Build a strategy and save it here for
                instant reload.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {savedStrategies.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.symbol} · {item.legs.length} leg
                        {item.legs.length === 1 ? '' : 's'} · {item.createdAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadStrategy(item.legs)}
                        className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${item.name}`}
                        onClick={() => onDeleteSavedStrategy(item.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'DRAFTS' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (currentLegs.length === 0) return;
                const label =
                  draftName.trim() || `${symbol} Draft #${modeDrafts.length + 1}`;
                onSaveDraft(label, currentLegs);
                setDraftName('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder={`Draft name (e.g. ${symbol} Weekly Hedge)`}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={currentLegs.length === 0}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Draft</span>
              </button>
            </form>

            {modeDrafts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                No {tradingMode.toUpperCase()} draft portfolios yet. Click{' '}
                <strong className="text-blue-600">Add to Drafts</strong> to save baskets
                for this mode.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {modeDrafts.map((draft) => {
                  const dMode = draft.mode ?? 'virtual';
                  return (
                    <div
                      key={draft.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-900">
                            {draft.name}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                              dMode === 'live'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {dMode}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {draft.symbol} · {draft.legs.length} leg
                          {draft.legs.length === 1 ? '' : 's'} · {draft.createdAt}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLoadStrategy(draft.legs)}
                          className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          Load
                        </button>
                        {onDeleteDraft && (
                          <button
                            type="button"
                            aria-label={`Delete ${draft.name}`}
                            onClick={() => onDeleteDraft(draft.id)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
