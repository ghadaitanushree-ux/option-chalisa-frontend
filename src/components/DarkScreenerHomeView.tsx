import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart2,
  BarChart3,
  CandlestickChart,
  Compass,
  Database,
  Flame,
  Layers,
  LineChart,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BUILTIN_FNO_INSTRUMENTS, FnoInstrument } from '../data/fnoInstruments';
import {
  AnalyseSubTool,
  FeedConfig,
  FeedMode,
  LiveConnectionStatus,
  LiveQuoteSnapshot,
  OptionChainRow,
  TradeSubTool,
} from '../types/options';
import { RegisteredAccountPublic } from '../utils/authAccounts';
import { formatNiftyPrice } from '../utils/formatters';
import { ScannerChartOpenContext } from '../utils/scannerEngine';
import { getATMStrike, getLotSize } from '../utils/strategyMath';
import { CustomScannerView } from './CustomScannerView';

interface DarkScreenerHomeViewProps {
  symbol: string;
  spot: number;
  prevClose: number;
  futPrice: number;
  indiaVix: number;
  ivp: number;
  pcr: number;
  chain: OptionChainRow[];
  instruments: FnoInstrument[];
  liveQuotesBySymbol: Record<string, LiveQuoteSnapshot>;
  feedMode: FeedMode;
  feedConfig: FeedConfig;
  liveStatus: LiveConnectionStatus;
  isMarketOpen: boolean;
  backendInstrumentsSynced: boolean;
  upstoxConnected: boolean;
  authAccount: RegisteredAccountPublic | null;
  registeredAccountsCount: number;
  onOpenLogin: () => void;
  onOpenSignUp: () => void;
  onOpenAccountsList: () => void;
  onLogout: () => void;
  onConnectUpstox: () => void;
  onChangeFeedMode: (mode: FeedMode) => void;
  onOpenFeedSettings: () => void;
  onSelectSymbol: (symbol: string) => void;
  onOpenOptionChain: (symbol?: string) => void;
  onOpenStrategy: (symbol?: string, tool?: TradeSubTool) => void;
  onOpenChart: (symbol: string, scannerContext?: ScannerChartOpenContext) => void;
  onOpenAnalyseTool: (tool: AnalyseSubTool, symbol?: string) => void;
  onSyncSymbols: (symbols: string[]) => void;
}

type LeftRailSection = 'SCREENERS' | 'MOVERS';
type ScreenerCenterMode = 'DIRECTORY' | 'LIVE_SCANNER';
type MoverFilterTab = 'ALL' | 'GAINERS' | 'LOSERS' | 'INDICES';
type RightListTab = 'TRENDING' | 'GAINERS' | 'LOSERS';

interface EnrichedQuoteItem {
  symbol: string;
  name: string;
  category: 'INDEX' | 'STOCK';
  sector: string;
  spot: number;
  prevClose: number;
  futPrice: number;
  chgPoints: number;
  chgPct: number;
  pcr: number;
  iv: number;
  ivp: number;
  lotSize: number;
  buildup: string;
  isLiveSynced: boolean;
  isActiveSymbol: boolean;
}

const SECTOR_MAP: Record<string, string> = {
  NIFTY: 'Benchmark Index',
  BANKNIFTY: 'Banking Index',
  FINNIFTY: 'Financials Index',
  MIDCPNIFTY: 'Midcap Index',
  NIFTYNXT50: 'Next 50 Index',
  SENSEX: 'BSE Benchmark',
  BANKEX: 'BSE Banking',
  INDIAVIX: 'Volatility Index',
  RELIANCE: 'Energy & Retail',
  HDFCBANK: 'Banking',
  ICICIBANK: 'Banking',
  SBIN: 'PSU Banking',
  AXISBANK: 'Banking',
  KOTAKBANK: 'Banking',
  INDUSINDBK: 'Banking',
  TCS: 'IT Services',
  INFY: 'IT Services',
  WIPRO: 'IT Services',
  HCLTECH: 'IT Services',
  TECHM: 'IT Services',
  TATAMOTORS: 'Automobiles',
  MARUTI: 'Automobiles',
  M_M: 'Automobiles',
  BAJAJ_AUTO: 'Automobiles',
  SUNPHARMA: 'Pharma',
  DRREDDY: 'Pharma',
  CIPLA: 'Pharma',
  ITC: 'FMCG',
  HINDUNILVR: 'FMCG',
  BHARTIARTL: 'Telecom',
  LT: 'Infrastructure',
  BAJFINANCE: 'NBFC',
  ADANIENT: 'Metals & Infra',
  TITAN: 'Consumer',
  TATASTEEL: 'Metals',
};

const TICKER_INDEX_ORDER = [
  'NIFTY',
  'BANKNIFTY',
  'FINNIFTY',
  'MIDCPNIFTY',
  'SENSEX',
  'INDIAVIX',
] as const;

function inferBuildup(chgPct: number, pcr: number): string {
  if (chgPct >= 0.45) {
    return pcr >= 1.0 ? 'Long Buildup' : 'Short Covering';
  }
  if (chgPct <= -0.45) {
    return pcr <= 0.95 ? 'Short Buildup' : 'Long Unwinding';
  }
  return pcr >= 1.05 ? 'Put Support' : 'Range Consolidation';
}

function buildMiniTrendSeries(
  seedKey: string,
  spot: number,
  prevClose: number,
  points = 16
): number[] {
  const start = prevClose > 0 ? prevClose : spot;
  const end = spot > 0 ? spot : start;
  const delta = end - start;
  let hash = 0;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) % 9973;
  }

  const out: number[] = [];
  const amplitude = Math.max(Math.abs(delta) * 0.28, start * 0.0014, 0.25);
  for (let i = 0; i < points; i += 1) {
    const t = i / (points - 1);
    const wave =
      Math.sin(t * Math.PI * 2.4 + (hash % 17)) * 0.55 +
      Math.cos(t * Math.PI * 4.1 + (hash % 11)) * 0.45;
    const damp = 1 - Math.abs(t * 2 - 1) * 0.65;
    const val = start + delta * t + wave * amplitude * damp * (i === 0 || i === points - 1 ? 0 : 1);
    out.push(Number(val.toFixed(2)));
  }
  return out;
}

interface MiniTrendSparklineProps {
  seedKey: string;
  spot: number;
  prevClose: number;
  width?: number;
  height?: number;
  className?: string;
}

const MiniTrendSparkline: React.FC<MiniTrendSparklineProps> = ({
  seedKey,
  spot,
  prevClose,
  width = 68,
  height = 24,
  className = '',
}) => {
  const series = useMemo(
    () => buildMiniTrendSeries(seedKey, spot, prevClose),
    [seedKey, spot, prevClose]
  );

  const isPositive = spot >= prevClose;
  const strokeColor = isPositive ? '#10B981' : '#F43F5E';

  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = Math.max(max - min, 0.0001);
  const padY = 2;

  const coords = series.map((v, idx) => {
    const x = (idx / Math.max(series.length - 1, 1)) * width;
    const y = height - padY - ((v - min) / span) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePoints = coords.join(' ');
  const areaPoints = `0,${height} ${linePoints} ${width},${height}`;
  const gradId = `spark-${seedKey.replace(/[^A-Z0-9]/gi, '')}-${isPositive ? 'up' : 'dn'}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradId})`} />
      <polyline
        points={linePoints}
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
};

interface ScreenerCardDef {
  id: string;
  title: string;
  tag: string;
  metricHint: string;
  description: string;
  accent: 'blue' | 'emerald' | 'amber' | 'orange';
  icon: React.ReactNode;
  onOpen: () => void;
}

export const DarkScreenerHomeView: React.FC<DarkScreenerHomeViewProps> = ({
  symbol,
  spot,
  prevClose,
  futPrice,
  indiaVix,
  ivp,
  pcr,
  chain,
  instruments,
  liveQuotesBySymbol,
  feedMode,
  feedConfig,
  liveStatus,
  isMarketOpen,
  backendInstrumentsSynced,
  upstoxConnected,
  authAccount,
  registeredAccountsCount,
  onOpenLogin,
  onOpenSignUp,
  onOpenAccountsList,
  onLogout,
  onConnectUpstox,
  onChangeFeedMode,
  onOpenFeedSettings,
  onSelectSymbol,
  onOpenOptionChain,
  onOpenStrategy,
  onOpenChart,
  onOpenAnalyseTool,
  onSyncSymbols,
}) => {
  const [railSection, setRailSection] = useState<LeftRailSection>('SCREENERS');
  const [centerMode, setCenterMode] = useState<ScreenerCenterMode>('DIRECTORY');
  const [moverFilter, setMoverFilter] = useState<MoverFilterTab>('ALL');
  const [rightListTab, setRightListTab] = useState<RightListTab>('TRENDING');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [moversSearch, setMoversSearch] = useState<string>('');
  const [lookupSymbol, setLookupSymbol] = useState<string>(symbol);

  const universeList = useMemo(
    () => (instruments.length > 0 ? instruments : BUILTIN_FNO_INSTRUMENTS),
    [instruments]
  );

  const activeAtmIv = useMemo(() => {
    if (!chain || chain.length === 0 || spot <= 0) return 14.8;
    const atm = getATMStrike(spot, chain);
    const row = chain.find((r) => r.strike === atm);
    if (!row) return 14.8;
    const ivs = [row.call.iv, row.put.iv].filter((v) => v > 0);
    if (ivs.length === 0) return 14.8;
    return Number((ivs.reduce((a, b) => a + b, 0) / ivs.length).toFixed(1));
  }, [chain, spot]);

  const enrichedQuotes = useMemo<EnrichedQuoteItem[]>(() => {
    const activeUpper = symbol.trim().toUpperCase();

    return universeList.map((inst) => {
      const symUpper = inst.symbol.trim().toUpperCase();
      const q = liveQuotesBySymbol[symUpper];
      const isActive = symUpper === activeUpper;

      const resolvedSpot = isActive
        ? spot
        : q && q.spot > 0
        ? q.spot
        : inst.spot;
      const resolvedPrev = isActive
        ? prevClose
        : q && q.prevClose > 0
        ? q.prevClose
        : inst.prevClose;
      const resolvedFut = isActive
        ? futPrice
        : q && q.futPrice > 0
        ? q.futPrice
        : inst.futPrice;
      const resolvedPcr = isActive
        ? pcr
        : q && q.pcr > 0
        ? q.pcr
        : inst.category === 'INDEX'
        ? 1.04
        : 0.96;
      const resolvedIv = isActive
        ? activeAtmIv
        : q && q.atmIv > 0
        ? q.atmIv
        : inst.vix;
      const resolvedIvp = isActive
        ? ivp
        : q && q.ivp !== undefined
        ? q.ivp
        : inst.ivp;

      const chgPoints = resolvedSpot - resolvedPrev;
      const chgPct = resolvedPrev > 0 ? (chgPoints / resolvedPrev) * 100 : 0;
      const buildup =
        !isActive && q?.oiBuildup
          ? q.oiBuildup
          : inferBuildup(chgPct, resolvedPcr);

      return {
        symbol: symUpper,
        name: inst.name,
        category: inst.category,
        sector: SECTOR_MAP[symUpper] || (inst.category === 'INDEX' ? 'Index' : 'F&O Equity'),
        spot: resolvedSpot,
        prevClose: resolvedPrev,
        futPrice: resolvedFut,
        chgPoints,
        chgPct,
        pcr: resolvedPcr,
        iv: resolvedIv,
        ivp: resolvedIvp,
        lotSize: inst.lotSize || getLotSize(symUpper),
        buildup,
        isLiveSynced: Boolean(q) || (isActive && feedMode === 'LIVE'),
        isActiveSymbol: isActive,
      };
    });
  }, [
    universeList,
    liveQuotesBySymbol,
    symbol,
    spot,
    prevClose,
    futPrice,
    pcr,
    activeAtmIv,
    ivp,
    feedMode,
  ]);

  const quoteMap = useMemo(() => {
    const map = new Map<string, EnrichedQuoteItem>();
    for (const item of enrichedQuotes) {
      map.set(item.symbol, item);
    }
    return map;
  }, [enrichedQuotes]);

  const indexTickerItems = useMemo(() => {
    return TICKER_INDEX_ORDER.map((key) => {
      if (key === 'INDIAVIX') {
        const vixLive = liveQuotesBySymbol['INDIAVIX'];
        const vixSpot = vixLive && vixLive.spot > 0 ? vixLive.spot : indiaVix;
        const vixPrev =
          vixLive && vixLive.prevClose > 0 ? vixLive.prevClose : Math.max(vixSpot - 0.18, 8);
        const diff = vixSpot - vixPrev;
        const pct = vixPrev > 0 ? (diff / vixPrev) * 100 : 0;
        return {
          symbol: 'INDIAVIX',
          label: 'INDIA VIX',
          spot: vixSpot,
          prevClose: vixPrev,
          chgPoints: diff,
          chgPct: pct,
          isIndexTradable: false,
        };
      }

      const found = quoteMap.get(key);
      if (found) {
        return {
          symbol: found.symbol,
          label: found.symbol,
          spot: found.spot,
          prevClose: found.prevClose,
          chgPoints: found.chgPoints,
          chgPct: found.chgPct,
          isIndexTradable: true,
        };
      }

      return {
        symbol: key,
        label: key,
        spot: 0,
        prevClose: 0,
        chgPoints: 0,
        chgPct: 0,
        isIndexTradable: true,
      };
    });
  }, [liveQuotesBySymbol, indiaVix, quoteMap]);

  const activeLookupQuote = useMemo<EnrichedQuoteItem>(() => {
    const clean = lookupSymbol.trim().toUpperCase();
    return (
      quoteMap.get(clean) ||
      quoteMap.get(symbol.trim().toUpperCase()) ||
      enrichedQuotes[0]
    );
  }, [lookupSymbol, quoteMap, symbol, enrichedQuotes]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return enrichedQuotes.slice(0, 8);
    }
    return enrichedQuotes
      .filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [searchQuery, enrichedQuotes]);

  const rightSidebarList = useMemo(() => {
    const stocksAndIndices = enrichedQuotes;
    if (rightListTab === 'GAINERS') {
      return [...stocksAndIndices]
        .sort((a, b) => b.chgPct - a.chgPct)
        .slice(0, 8);
    }
    if (rightListTab === 'LOSERS') {
      return [...stocksAndIndices]
        .sort((a, b) => a.chgPct - b.chgPct)
        .slice(0, 8);
    }
    // TRENDING: prioritize live-synced + strongest absolute movers
    return [...stocksAndIndices]
      .sort((a, b) => {
        const liveDelta = Number(b.isLiveSynced) - Number(a.isLiveSynced);
        if (liveDelta !== 0) return liveDelta;
        return Math.abs(b.chgPct) - Math.abs(a.chgPct);
      })
      .slice(0, 8);
  }, [enrichedQuotes, rightListTab]);

  const moversTableRows = useMemo(() => {
    const q = moversSearch.trim().toLowerCase();
    let list = enrichedQuotes;
    if (moverFilter === 'INDICES') {
      list = list.filter((i) => i.category === 'INDEX');
    } else if (moverFilter === 'GAINERS') {
      list = [...list].sort((a, b) => b.chgPct - a.chgPct);
    } else if (moverFilter === 'LOSERS') {
      list = [...list].sort((a, b) => a.chgPct - b.chgPct);
    } else {
      list = [...list].sort((a, b) => Math.abs(b.chgPct) - Math.abs(a.chgPct));
    }

    if (q) {
      list = list.filter(
        (item) =>
          item.symbol.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q) ||
          item.sector.toLowerCase().includes(q)
      );
    }
    return list.slice(0, 45);
  }, [enrichedQuotes, moverFilter, moversSearch]);

  const handleInspectLookup = (sym: string) => {
    const clean = sym.trim().toUpperCase();
    if (!clean || clean === 'INDIAVIX') return;
    setLookupSymbol(clean);
    onSelectSymbol(clean);
  };

  const handleTriggerRefreshUniverse = () => {
    const priority = universeList.slice(0, 24).map((i) => i.symbol);
    onSyncSymbols(priority);
  };

  const popularCards: ScreenerCardDef[] = [
    {
      id: 'index-aligned',
      title: 'Index-Aligned Volume Scanner',
      tag: '15m / 1H Ready',
      metricHint: 'EMA20 · VWAP · Vol ≥ 1.5x · RSI',
      description:
        'Detects NIFTY, BANKNIFTY & SENSEX directional bias and surfaces breakout stocks with volume confirmation.',
      accent: 'emerald',
      icon: <ZapIcon />,
      onOpen: () => {
        setRailSection('SCREENERS');
        setCenterMode('LIVE_SCANNER');
      },
    },
    {
      id: 'custom-screener',
      title: 'Custom Rule Stock Screener',
      tag: 'Multi-Factor',
      metricHint: 'EMA · RSI · Range · VWAP Cross',
      description:
        'Build, save & execute live NSE F&O scans across candlesticks, moving averages & volatility triggers.',
      accent: 'blue',
      icon: <SlidersHorizontal className="h-4 w-4 text-blue-400" />,
      onOpen: () => onOpenAnalyseTool('SCREENER', activeLookupQuote.symbol),
    },
    {
      id: 'option-chain-hub',
      title: 'Live Option Chain Matrix',
      tag: 'Greeks & OI',
      metricHint: `${activeLookupQuote.symbol} · PCR ${activeLookupQuote.pcr.toFixed(2)}`,
      description:
        'Strike-by-strike CE/PE LTP, IV, Delta, Theta, OI concentration bars & single-click B/S leg execution.',
      accent: 'orange',
      icon: <Table2 className="h-4 w-4 text-orange-400" />,
      onOpen: () => onOpenOptionChain(activeLookupQuote.symbol),
    },
    {
      id: 'strategy-builder',
      title: 'Strategy Builder & Payoff',
      tag: 'Risk Engine',
      metricHint: 'Payoff Curve · Greeks · POP',
      description:
        'Simulate multi-leg spreads, Iron Condors & straddles with real-time margin, breakevens & expiry P&L.',
      accent: 'blue',
      icon: <TrendingUp className="h-4 w-4 text-blue-400" />,
      onOpen: () => onOpenStrategy(activeLookupQuote.symbol, 'STRATEGY_BUILDER'),
    },
  ];

  const marketMoverCards: ScreenerCardDef[] = [
    {
      id: 'fno-movers-explorer',
      title: 'F&O Top Gainers & Losers',
      tag: `${enrichedQuotes.length} Contracts`,
      metricHint: 'Intraday % Change · PCR · Buildup',
      description:
        'Rank NSE indices and F&O stocks by intraday percentage momentum, put-call ratio & futures positioning.',
      accent: 'emerald',
      icon: <BarChart2 className="h-4 w-4 text-emerald-400" />,
      onOpen: () => setRailSection('MOVERS'),
    },
    {
      id: 'sector-heatmap',
      title: 'F&O Sector Heatmap',
      tag: 'Breadth Map',
      metricHint: 'Banking · IT · Auto · Energy',
      description:
        'Visual color intensity grid highlighting sector rotation, heavyweight outperformance & laggards.',
      accent: 'amber',
      icon: <Flame className="h-4 w-4 text-amber-400" />,
      onOpen: () => onOpenAnalyseTool('HEATMAP', activeLookupQuote.symbol),
    },
    {
      id: 'stock-data-explorer',
      title: 'Stock Data & OI Screener',
      tag: 'Futures Data',
      metricHint: 'IVP · ATM IV · Long/Short Flags',
      description:
        'Inspect spot-to-futures spread, implied volatility percentile & institutional positioning by symbol.',
      accent: 'blue',
      icon: <Database className="h-4 w-4 text-blue-400" />,
      onOpen: () => onOpenAnalyseTool('STOCK_DATA', activeLookupQuote.symbol),
    },
    {
      id: 'market-analysis',
      title: 'Market Analysis & Breadth',
      tag: 'Macro Pulse',
      metricHint: `VIX ${indiaVix.toFixed(2)} · Advance/Decline`,
      description:
        'Session volatility regime, India VIX divergence & aggregate market sentiment across NSE derivatives.',
      accent: 'orange',
      icon: <Compass className="h-4 w-4 text-orange-400" />,
      onOpen: () => onOpenAnalyseTool('MARKET_ANALYSIS', activeLookupQuote.symbol),
    },
  ];

  const oiStrategyCards: ScreenerCardDef[] = [
    {
      id: 'open-interest-walls',
      title: 'Open Interest & Max Pain',
      tag: 'OI Walls',
      metricHint: 'Call Resistance · Put Support',
      description:
        'Track Call vs Put OI concentration and intraday OI shift to pinpoint key option writer strike zones.',
      accent: 'blue',
      icon: <BarChart3 className="h-4 w-4 text-blue-400" />,
      onOpen: () => onOpenAnalyseTool('OPEN_INTEREST', activeLookupQuote.symbol),
    },
    {
      id: 'multi-strike-oi',
      title: 'Multi-Strike OI Progression',
      tag: 'Time-Series',
      metricHint: 'Intraday Strike Battles',
      description:
        'Compare intraday OI unwinding and aggressive writing across active ATM/OTM strikes simultaneously.',
      accent: 'emerald',
      icon: <Layers className="h-4 w-4 text-emerald-400" />,
      onOpen: () => onOpenAnalyseTool('MULTI_STRIKE_OI', activeLookupQuote.symbol),
    },
    {
      id: 'technical-signals',
      title: 'Technical Signals Engine',
      tag: 'Momentum',
      metricHint: 'EMA Crossovers · RSI Regime',
      description:
        'Automated multi-indicator trend scores, support/resistance bands & momentum triggers for active symbols.',
      accent: 'amber',
      icon: <Activity className="h-4 w-4 text-amber-400" />,
      onOpen: () => onOpenAnalyseTool('TECHNICAL_SIGNALS', activeLookupQuote.symbol),
    },
    {
      id: 'expiry-trades',
      title: 'Expiry Day Setups & Wizard',
      tag: 'Theta Edge',
      metricHint: 'High POP · Defined Risk',
      description:
        'Curated directional & non-directional expiry spreads tailored to current spot & IV conditions.',
      accent: 'orange',
      icon: <Sparkles className="h-4 w-4 text-orange-400" />,
      onOpen: () => onOpenStrategy(activeLookupQuote.symbol, 'EXPIRY_TRADES'),
    },
  ];

  const renderCardGrid = (sectionTitle: string, subtitle: string, cards: ScreenerCardDef[]) => (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-200">
            {sectionTitle}
          </h2>
          <span className="text-[11px] text-slate-500">{subtitle}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={card.onOpen}
            className="group flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0F1623] p-4 text-left transition-colors hover:border-slate-600 hover:bg-[#141E30] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-[#182236] group-hover:border-slate-600">
                    {card.icon}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-[13px] font-semibold text-slate-100 group-hover:text-white">
                      {card.title}
                    </h3>
                    <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-400">
                      {card.metricHint}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                  {card.tag}
                </span>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {card.description}
              </p>
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-[11px] font-medium text-slate-400 group-hover:text-blue-400">
              <span>Open screener view</span>
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );

  const feedLabel =
    feedMode === 'LIVE'
      ? upstoxConnected
        ? 'LIVE UPSTOX'
        : liveStatus === 'CONNECTED'
        ? 'LIVE STREAM'
        : 'LIVE PREVIEW'
      : 'MODEL FEED';

  return (
    <div className="space-y-4">
      {/* 1. Top Search Bar + Live Indices Ticker Strip */}
      <section className="rounded-xl border border-slate-800 bg-[#0F1623] p-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Global Symbol Search Input */}
          <div className="relative flex-1 max-w-2xl">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => {
                window.setTimeout(() => setSearchFocused(false), 160);
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchResults.length > 0) {
                  handleInspectLookup(searchResults[0].symbol);
                  setSearchFocused(false);
                }
                if (e.key === 'Escape') {
                  setSearchFocused(false);
                }
              }}
              placeholder="Search NIFTY, BANKNIFTY, RELIANCE, HDFCBANK, TCS for quote lookup, chain or chart..."
              aria-label="Search NSE indices and F&O stocks"
              className="h-10 w-full rounded-lg border border-slate-700/80 bg-[#090D16] pl-9 pr-20 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {searchFocused && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-11 z-40 max-h-80 overflow-y-auto rounded-lg border border-slate-700 bg-[#111927] shadow-2xl">
                <div className="border-b border-slate-800 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {searchQuery.trim()
                    ? `Matches (${searchResults.length})`
                    : 'Quick Symbol Lookup'}
                </div>
                <div className="divide-y divide-slate-800/70">
                  {searchResults.map((item) => {
                    const isUp = item.chgPoints >= 0;
                    return (
                      <div
                        key={item.symbol}
                        className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#182236]"
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleInspectLookup(item.symbol);
                            setSearchQuery(item.symbol);
                            setSearchFocused(false);
                          }}
                          className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-100">
                                {item.symbol}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {item.sector}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              {item.name}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="text-xs font-semibold text-slate-100">
                              {formatNiftyPrice(item.spot)}
                            </div>
                            <div
                              className={`text-[11px] ${
                                isUp ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {isUp ? '+' : ''}
                              {item.chgPct.toFixed(2)}%
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              onSelectSymbol(item.symbol);
                              setSearchFocused(false);
                              onOpenChart(item.symbol);
                            }}
                            className="rounded border border-slate-700 bg-[#090D16] px-2 py-1 text-[10px] font-semibold text-slate-300 hover:border-blue-500 hover:text-blue-400"
                          >
                            Chart
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setSearchFocused(false);
                              onOpenOptionChain(item.symbol);
                            }}
                            className="rounded bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-500"
                          >
                            Chain
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Live Feed & Sync Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
              <span
                className={`font-semibold ${
                  feedMode === 'LIVE' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {feedLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isMarketOpen ? 'NSE OPEN' : 'NSE CLOSED'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {universeList.length} {backendInstrumentsSynced ? 'Synced' : 'Loaded'}
              </span>
            </div>

            <div className="inline-flex rounded-md border border-slate-700 bg-[#090D16] p-0.5">
              <button
                type="button"
                onClick={() => onChangeFeedMode('LIVE')}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  feedMode === 'LIVE'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => onChangeFeedMode('MOCK')}
                className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  feedMode === 'MOCK'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Mock
              </button>
            </div>

            <button
              type="button"
              onClick={handleTriggerRefreshUniverse}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#131C2E] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#182236] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3 w-3 text-blue-400" aria-hidden="true" />
              <span>Sync Quotes</span>
            </button>

            <button
              type="button"
              onClick={onOpenFeedSettings}
              className="rounded-md border border-slate-700 bg-[#131C2E] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
            >
              Feed Settings
            </button>
          </div>
        </div>

        {/* Live Market Indices Ticker Strip with Mini Sparklines */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {indexTickerItems.map((idxItem) => {
            const isUp = idxItem.chgPoints >= 0;
            const isSelected =
              idxItem.isIndexTradable &&
              activeLookupQuote.symbol === idxItem.symbol;

            return (
              <button
                key={idxItem.symbol}
                type="button"
                onClick={() => {
                  if (idxItem.isIndexTradable) {
                    handleInspectLookup(idxItem.symbol);
                  } else {
                    onOpenAnalyseTool('IV_CHART', activeLookupQuote.symbol);
                  }
                }}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                  isSelected
                    ? 'border-blue-500 bg-[#162136]'
                    : 'border-slate-800 bg-[#0B101B] hover:border-slate-700 hover:bg-[#131C2E]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[11px] font-semibold tracking-wide text-slate-300">
                      {idxItem.label}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[13px] font-bold tabular-nums text-slate-100">
                    {idxItem.symbol === 'INDIAVIX'
                      ? idxItem.spot.toFixed(2)
                      : formatNiftyPrice(idxItem.spot)}
                  </div>
                  <div
                    className={`mt-0.5 flex items-center gap-1 font-mono text-[11px] font-medium tabular-nums ${
                      isUp ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isUp ? (
                      <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isUp ? '+' : ''}
                      {idxItem.chgPct.toFixed(2)}%
                    </span>
                  </div>
                </div>

                <MiniTrendSparkline
                  seedKey={idxItem.symbol}
                  spot={idxItem.spot}
                  prevClose={idxItem.prevClose}
                  width={56}
                  height={26}
                  className="shrink-0"
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Three-Zone Workspace: Left Sub-Nav Rail | Center Hub/Movers | Right Quote Lookup + Lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Sub-Nav Rail */}
        <aside className="lg:col-span-2">
          <div className="rounded-xl border border-slate-800 bg-[#0F1623] p-2.5 lg:sticky lg:top-4">
            <div className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Screener Desk
            </div>

            <nav aria-label="Screener workspace rail" className="flex gap-1 overflow-x-auto lg:flex-col">
              <button
                type="button"
                onClick={() => {
                  setRailSection('SCREENERS');
                  setCenterMode('DIRECTORY');
                }}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  railSection === 'SCREENERS'
                    ? 'bg-blue-600/15 text-blue-400 border border-blue-500/40'
                    : 'text-slate-300 border border-transparent hover:bg-[#162033] hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Screeners</span>
              </button>

              <button
                type="button"
                onClick={() => setRailSection('MOVERS')}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  railSection === 'MOVERS'
                    ? 'bg-blue-600/15 text-blue-400 border border-blue-500/40'
                    : 'text-slate-300 border border-transparent hover:bg-[#162033] hover:text-white'
                }`}
              >
                <BarChart2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Market Movers</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenOptionChain(activeLookupQuote.symbol)}
                className="flex items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-[#162033] hover:text-white whitespace-nowrap shrink-0"
              >
                <Table2 className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                <span>Option Chain</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenStrategy(activeLookupQuote.symbol, 'STRATEGY_BUILDER')}
                className="flex items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-[#162033] hover:text-white whitespace-nowrap shrink-0"
              >
                <TrendingUp className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <span>Strategy</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenChart(activeLookupQuote.symbol)}
                className="flex items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-[#162033] hover:text-white whitespace-nowrap shrink-0"
              >
                <CandlestickChart className="h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />
                <span>Charts</span>
              </button>
            </nav>

            <div className="mt-3 hidden border-t border-slate-800 pt-3 lg:block">
              <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Analytics Jump
              </div>
              <div className="space-y-0.5">
                {(
                  [
                    ['OPEN_INTEREST', 'Open Interest', BarChart3],
                    ['MULTI_STRIKE_OI', 'Multi Strike OI', Layers],
                    ['HEATMAP', 'Sector Heatmap', Flame],
                    ['IV_CHART', 'IV & Skew', LineChart],
                    ['FII_DII_DATA', 'FII / DII Flow', Database],
                  ] as const
                ).map(([toolKey, label, IconComp]) => (
                  <button
                    key={toolKey}
                    type="button"
                    onClick={() => onOpenAnalyseTool(toolKey, activeLookupQuote.symbol)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-400 transition-colors hover:bg-[#162033] hover:text-slate-100"
                  >
                    <IconComp className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 border-t border-slate-800 pt-3">
              <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Accounts &amp; Admin
              </div>
              <div className="space-y-1">
                {!authAccount && (
                  <>
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] font-semibold text-slate-300 transition-colors hover:bg-[#162033] hover:text-white"
                    >
                      <LogIn className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                      <span>Trader Login</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenSignUp}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] font-semibold text-orange-300 transition-colors hover:bg-[#162033] hover:text-orange-200"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                      <span>Create Account</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onOpenAccountsList}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-300 transition-colors hover:bg-[#162033] hover:text-white"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Users className="h-3.5 w-3.5 shrink-0 text-blue-400" aria-hidden="true" />
                    <span className="truncate">Registered List</span>
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {registeredAccountsCount}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Center Workspace */}
        <div className="space-y-4 lg:col-span-6">
          {railSection === 'SCREENERS' ? (
            <>
              {/* Center Top Mode Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0F1623] px-4 py-3">
                <div>
                  <h1 className="text-sm font-bold text-slate-100">
                    {centerMode === 'DIRECTORY'
                      ? 'Option Chalisa Screeners & Derivatives Hub'
                      : 'Live Index-Aligned & Custom Rule Screener'}
                  </h1>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Active symbol: <span className="font-mono font-semibold text-slate-200">{activeLookupQuote.symbol}</span> ·{' '}
                    Click any strategy or scanner module below to launch with live NSE data
                  </p>
                </div>

                <div className="inline-flex rounded-lg border border-slate-700 bg-[#090D16] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCenterMode('DIRECTORY')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      centerMode === 'DIRECTORY'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Screener Hub
                  </button>
                  <button
                    type="button"
                    onClick={() => setCenterMode('LIVE_SCANNER')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      centerMode === 'LIVE_SCANNER'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Live Screener
                  </button>
                </div>
              </div>

              {centerMode === 'DIRECTORY' ? (
                <div className="space-y-6">
                  {renderCardGrid(
                    'Popular',
                    'High-conviction index scanners, option chain & payoff tools',
                    popularCards
                  )}
                  {renderCardGrid(
                    'Market Movers',
                    'Intraday F&O price leaders, sector rotation & breadth',
                    marketMoverCards
                  )}
                  {renderCardGrid(
                    'OI & Momentum Strategies',
                    'Option writer walls, multi-strike OI & expiry theta edge',
                    oiStrategyCards
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-white p-2 text-slate-900">
                  <CustomScannerView
                    instruments={universeList}
                    feedMode={feedMode}
                    feedConfig={feedConfig}
                    isMarketOpen={isMarketOpen}
                    onOpenSymbolChart={onOpenChart}
                    onOpenSymbolOptionChain={(sym) => onOpenOptionChain(sym)}
                  />
                </div>
              )}
            </>
          ) : (
            /* Full Interactive Dark Market Movers Table */
            <div className="rounded-xl border border-slate-800 bg-[#0F1623]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
                <div>
                  <h1 className="text-sm font-bold text-slate-100">
                    F&amp;O Market Movers
                  </h1>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Live intraday moves, PCR &amp; OI buildup across {universeList.length} NSE F&amp;O contracts
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={moversSearch}
                      onChange={(e) => setMoversSearch(e.target.value)}
                      placeholder="Filter symbol..."
                      className="h-8 w-36 rounded-md border border-slate-700 bg-[#090D16] pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleTriggerRefreshUniverse}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700 bg-[#131C2E] px-2.5 text-[11px] font-semibold text-slate-200 hover:border-slate-500"
                  >
                    <RefreshCw className="h-3 w-3 text-blue-400" />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 px-4 py-2">
                {(
                  [
                    ['ALL', 'All Movers'],
                    ['GAINERS', 'Top Gainers'],
                    ['LOSERS', 'Top Losers'],
                    ['INDICES', 'Indices'],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setMoverFilter(tabKey)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      moverFilter === tabKey
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:bg-[#182236] hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-[680px] overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#0B101B] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <tr className="border-b border-slate-800">
                      <th className="px-3.5 py-2.5">Symbol</th>
                      <th className="px-2.5 py-2.5 text-right">Spot LTP</th>
                      <th className="px-2.5 py-2.5 text-right">Chg %</th>
                      <th className="px-2.5 py-2.5 text-right">PCR</th>
                      <th className="hidden sm:table-cell px-2.5 py-2.5">Buildup</th>
                      <th className="px-3.5 py-2.5 text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {moversTableRows.map((row) => {
                      const isUp = row.chgPct >= 0;
                      const selected = activeLookupQuote.symbol === row.symbol;
                      return (
                        <tr
                          key={row.symbol}
                          onClick={() => handleInspectLookup(row.symbol)}
                          className={`cursor-pointer transition-colors ${
                            selected ? 'bg-[#172238]' : 'hover:bg-[#131C2E]'
                          }`}
                        >
                          <td className="px-3.5 py-2">
                            <div className="font-semibold text-slate-100">{row.symbol}</div>
                            <div className="text-[10px] text-slate-500">{row.sector}</div>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums text-slate-100">
                            {formatNiftyPrice(row.spot)}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-mono font-semibold tabular-nums ${
                              isUp ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {isUp ? '+' : ''}
                            {row.chgPct.toFixed(2)}%
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-300">
                            {row.pcr.toFixed(2)}
                          </td>
                          <td className="hidden sm:table-cell px-2.5 py-2 text-[11px] text-slate-400">
                            {row.buildup}
                          </td>
                          <td className="px-3.5 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectSymbol(row.symbol);
                                  onOpenChart(row.symbol);
                                }}
                                className="rounded border border-slate-700 bg-[#090D16] px-2 py-1 text-[10px] font-semibold text-slate-300 hover:border-blue-500 hover:text-blue-400"
                              >
                                Chart
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOptionChain(row.symbol);
                                }}
                                className="rounded bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-500"
                              >
                                Chain
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar: Trader Account + Quote Lookup + Trending / Top Gainers / Top Losers */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Trader Account & Upstox Session Card */}
          <div className="rounded-xl border border-slate-800 bg-[#0F1623] p-3.5">
            {authAccount ? (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Signed-In Trader
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold text-white">
                      {authAccount.name}
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-400">
                      {authAccount.contact}
                      {authAccount.upstoxClientId
                        ? ` · ID: ${authAccount.upstoxClientId}`
                        : ''}
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                    {authAccount.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={onOpenAccountsList}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-blue-500 hover:text-white whitespace-nowrap"
                  >
                    <Users className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                    <span>Accounts ({registeredAccountsCount})</span>
                  </button>
                  {!upstoxConnected && (
                    <button
                      type="button"
                      onClick={onConnectUpstox}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
                    >
                      <span>Connect Upstox</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#090D16] px-2.5 py-1.5 text-[11px] font-semibold text-rose-400 hover:border-rose-500/50 hover:bg-rose-500/10 whitespace-nowrap"
                  >
                    <LogOut className="h-3 w-3" aria-hidden="true" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Option Chalisa Account
                    </div>
                    <div className="mt-0.5 text-xs text-slate-300">
                      Sign in or register to save preferences &amp; client ID
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAccountsList}
                    className="shrink-0 rounded border border-slate-700 bg-[#131C2E] px-2 py-1 font-mono text-[10px] font-semibold text-slate-300 hover:border-blue-500 hover:text-white"
                  >
                    Users ({registeredAccountsCount})
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-blue-500 hover:bg-[#182236]"
                  >
                    <LogIn className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                    <span>Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSignUp}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Up</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quote Lookup Card */}
          <div className="rounded-xl border border-slate-800 bg-[#0F1623] p-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Quote Lookup
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-base font-bold text-slate-100">
                    {activeLookupQuote.symbol}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {activeLookupQuote.sector}
                  </span>
                </div>
              </div>

              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                {activeLookupQuote.isLiveSynced ? 'LIVE SYNC' : 'ACTIVE QUOTE'}
              </span>
            </div>

            {/* Spot + Mini Trend Sparkline */}
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {formatNiftyPrice(activeLookupQuote.spot)}
                </div>
                <div
                  className={`mt-0.5 flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums ${
                    activeLookupQuote.chgPoints >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  <span>
                    {activeLookupQuote.chgPoints >= 0 ? '+' : ''}
                    {activeLookupQuote.chgPoints.toFixed(2)}
                  </span>
                  <span>
                    ({activeLookupQuote.chgPoints >= 0 ? '+' : ''}
                    {activeLookupQuote.chgPct.toFixed(2)}%)
                  </span>
                </div>
              </div>

              <MiniTrendSparkline
                seedKey={`lookup-${activeLookupQuote.symbol}`}
                spot={activeLookupQuote.spot}
                prevClose={activeLookupQuote.prevClose}
                width={112}
                height={40}
              />
            </div>

            {/* 6-Cell Derivatives Metrics Grid */}
            <div className="mt-3.5 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-slate-800 bg-[#0B101B] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Prev Close
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {formatNiftyPrice(activeLookupQuote.prevClose)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B101B] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Futures
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {formatNiftyPrice(activeLookupQuote.futPrice)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B101B] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  PCR
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {activeLookupQuote.pcr.toFixed(2)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B101B] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  ATM IV
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {activeLookupQuote.iv.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B101B] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  IVP
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {Math.round(activeLookupQuote.ivp)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B101B] px-2.5 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  Lot Size
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
                  {activeLookupQuote.lotSize}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
              <span>OI Regime</span>
              <span className="font-semibold text-slate-200">
                {activeLookupQuote.buildup}
              </span>
            </div>

            {/* Direct Launch Actions */}
            <div className="mt-3.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onOpenOptionChain(activeLookupQuote.symbol)}
                className="rounded-lg bg-blue-600 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
              >
                Option Chain
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectSymbol(activeLookupQuote.symbol);
                  onOpenChart(activeLookupQuote.symbol);
                }}
                className="rounded-lg border border-slate-700 bg-[#131C2E] px-2.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
              >
                Chart
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenStrategy(activeLookupQuote.symbol, 'STRATEGY_BUILDER')
                }
                className="rounded-lg border border-slate-700 bg-[#131C2E] px-2.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
              >
                Strategy
              </button>
            </div>
          </div>

          {/* Segmented List: Trending / Top Gainers / Top Losers */}
          <div className="rounded-xl border border-slate-800 bg-[#0F1623]">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 pt-2.5">
              <div className="flex items-center gap-1">
                {(
                  [
                    ['TRENDING', 'Trending'],
                    ['GAINERS', 'Top Gainers'],
                    ['LOSERS', 'Top Losers'],
                  ] as const
                ).map(([tabKey, label]) => {
                  const active = rightListTab === tabKey;
                  return (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setRightListTab(tabKey)}
                      className={`border-b-2 px-2.5 pb-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-blue-500 text-blue-400'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setRailSection('MOVERS')}
                className="pb-2 text-[11px] font-medium text-slate-400 hover:text-blue-400"
              >
                All Movers
              </button>
            </div>

            <div className="divide-y divide-slate-800/70">
              {rightSidebarList.map((item) => {
                const isUp = item.chgPct >= 0;
                const isPicked = activeLookupQuote.symbol === item.symbol;
                return (
                  <div
                    key={`${rightListTab}-${item.symbol}`}
                    onClick={() => handleInspectLookup(item.symbol)}
                    className={`flex cursor-pointer items-center justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                      isPicked ? 'bg-[#162136]' : 'hover:bg-[#131C2E]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-slate-100">
                          {item.symbol}
                        </span>
                        <span className="truncate text-[10px] text-slate-500">
                          {item.sector}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        PCR {item.pcr.toFixed(2)} · {item.buildup}
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs font-semibold text-slate-100">
                        {formatNiftyPrice(item.spot)}
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          isUp ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isUp ? '+' : ''}
                        {item.chgPct.toFixed(2)}%
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title={`Open ${item.symbol} Chart`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSymbol(item.symbol);
                          onOpenChart(item.symbol);
                        }}
                        className="rounded border border-slate-700 bg-[#090D16] px-1.5 py-1 text-[10px] font-semibold text-slate-300 hover:border-blue-500 hover:text-blue-400"
                      >
                        Chart
                      </button>
                      <button
                        type="button"
                        title={`Open ${item.symbol} Option Chain`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenOptionChain(item.symbol);
                        }}
                        className="rounded border border-blue-500/40 bg-blue-600/20 px-1.5 py-1 text-[10px] font-semibold text-blue-300 hover:bg-blue-600 hover:text-white"
                      >
                        Chain
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

const ZapIcon: React.FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#34D399"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </svg>
);
