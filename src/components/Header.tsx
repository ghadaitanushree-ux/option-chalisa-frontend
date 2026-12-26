import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Award,
  BarChart2,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  Flame,
  Landmark,
  Layers,
  LineChart,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  PlayCircle,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Table2,
  TrendingUp,
  Unplug,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  AnalyseSubTool,
  NavTabKey,
  TradeSubTool,
  TradingMode,
  UserProfile,
} from '../types/options';
import { RegisteredAccountPublic } from '../utils/authAccounts';
import { computeUserInitials } from '../utils/backendConfig';
import { getLotSize } from '../utils/strategyMath';

interface HeaderProps {
  symbol: string;
  activeTab: NavTabKey;
  activeTradeTool: TradeSubTool;
  activeAnalyseTool: AnalyseSubTool;
  onChangeTab: (tab: NavTabKey) => void;
  onSelectTradeTool: (tool: TradeSubTool) => void;
  onSelectAnalyseTool: (tool: AnalyseSubTool) => void;
  activeLegsCount: number;
  ordersCount: number;
  onOpenSettings: () => void;
  oiUnreadCount: number;
  oiSoundEnabled: boolean;
  isNseMarketOpen: boolean;
  isLiveFeedActive: boolean;
  onToggleOiSound: () => void;
  onOpenOiAlerts: () => void;
  upstoxConnected: boolean;
  isConnectingUpstox: boolean;
  onConnectUpstox: () => void;
  onDisconnectUpstox: () => void;
  userProfile: UserProfile | null;
  authAccount: RegisteredAccountPublic | null;
  registeredAccountsCount: number;
  onOpenLogin: () => void;
  onOpenSignUp: () => void;
  onOpenAccountsList: () => void;
  onLogout: () => void;
  tradingMode?: TradingMode;
  onChangeTradingMode?: (mode: TradingMode) => void;
}

interface TradeMenuItem {
  key: TradeSubTool;
  title: string;
  description: string;
  badge?: { text: string; variant: 'popular' | 'new' };
  icon: React.ReactNode;
}

interface AnalyseMenuItem {
  key: AnalyseSubTool;
  title: string;
  badge?: string;
  icon: React.ReactNode;
}

const TRADE_COL_1: TradeMenuItem[] = [
  {
    key: 'STRATEGY_BUILDER',
    title: 'Strategy Builder',
    description: 'Analyse your positions, or create and analyse new trades',
    badge: { text: 'Popular', variant: 'popular' },
    icon: <TrendingUp className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'STRATEGY_WIZARD',
    title: 'Strategy Wizard',
    description: 'Give a target and get the best trades for your target',
    icon: <Wand2 className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'EXPIRY_TRADES',
    title: 'Expiry Trades',
    description: 'Predict the expiry and get profitable option trades',
    icon: <CalendarClock className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'EASY_OPTIONS',
    title: 'Easy Options',
    description: 'Just guess up or down, and get simple trades with small risks',
    icon: <Sparkles className="h-4 w-4 text-blue-600" />,
  },
];

const TRADE_COL_2: TradeMenuItem[] = [
  {
    key: 'DRAFT_PORTFOLIOS',
    title: 'Draft Portfolios',
    description: 'Create, record, and track trades',
    icon: <Briefcase className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'MINDFUL_TRADING',
    title: 'Mindful Trading',
    description: 'Stop Impulsive Trading',
    badge: { text: 'New', variant: 'new' },
    icon: <ShieldCheck className="h-4 w-4 text-amber-600" />,
  },
];

const TRADE_COL_3: TradeMenuItem[] = [
  {
    key: 'LEARN_STRATEGIES',
    title: 'Learn Options Strategies',
    description: 'Learn about different Options trading strategies',
    badge: { text: 'New', variant: 'new' },
    icon: <Compass className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'LEARN_TRADING',
    title: 'Learn Options Trading',
    description: 'Free video courses on Options Trading',
    icon: <PlayCircle className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'VERIFIED_PNL',
    title: 'Verified P&L',
    description: 'Share your verified P&L. Or follow verified profitable traders',
    icon: <Award className="h-4 w-4 text-emerald-600" />,
  },
];

const ANALYSE_COL_1: AnalyseMenuItem[] = [
  {
    key: 'OPTION_CHAIN',
    title: 'Option Chain',
    icon: <Table2 className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'OPEN_INTEREST',
    title: 'Open Interest',
    badge: 'New And Improved',
    icon: <BarChart3 className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'MULTI_STRIKE_OI',
    title: 'Multi Strike OI',
    icon: <Layers className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'FII_DII_DATA',
    title: 'FII DII Data',
    icon: <Landmark className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'LIVE_OPTIONS_CHARTS',
    title: 'Live Options Charts',
    icon: <LineChart className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'MULTI_STRADDLE_STRANGLE',
    title: 'Multi Straddle-Strangle Charts',
    icon: <Activity className="h-4 w-4 text-blue-600" />,
  },
];

const ANALYSE_COL_2: AnalyseMenuItem[] = [
  {
    key: 'STOCK_DATA',
    title: 'Stock Data',
    icon: <Database className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'SCREENER',
    title: 'Scanner',
    icon: <SlidersHorizontal className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'TECHNICAL_SIGNALS',
    title: 'Technical Signals',
    icon: <TrendingUp className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'MARKET_ANALYSIS',
    title: 'Market Analysis',
    icon: <BarChart2 className="h-4 w-4 text-blue-600" />,
  },
];

const ANALYSE_COL_3: AnalyseMenuItem[] = [
  {
    key: 'IV_CHART',
    title: 'IV Chart',
    icon: <LineChart className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'STOCK_MARKET_CALENDAR',
    title: 'Stock Market Calendar',
    icon: <Calendar className="h-4 w-4 text-blue-600" />,
  },
  {
    key: 'HEATMAP',
    title: 'Heatmap',
    icon: <Flame className="h-4 w-4 text-orange-500" />,
  },
];

export const Header: React.FC<HeaderProps> = ({
  symbol,
  activeTab,
  activeTradeTool,
  activeAnalyseTool,
  onChangeTab,
  onSelectTradeTool,
  onSelectAnalyseTool,
  activeLegsCount,
  ordersCount,
  onOpenSettings,
  oiUnreadCount,
  oiSoundEnabled,
  isNseMarketOpen,
  isLiveFeedActive,
  onToggleOiSound,
  onOpenOiAlerts,
  upstoxConnected,
  isConnectingUpstox,
  onConnectUpstox,
  onDisconnectUpstox,
  userProfile,
  authAccount,
  registeredAccountsCount,
  onOpenLogin,
  onOpenSignUp,
  onOpenAccountsList,
  onLogout,
  tradingMode = 'virtual',
  onChangeTradingMode,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'TRADE' | 'ANALYSE' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const hasActiveSession =
    Boolean(authAccount) || Boolean(userProfile) || upstoxConnected;
  const displayName =
    authAccount?.name?.trim() ||
    userProfile?.name?.trim() ||
    (upstoxConnected ? 'Upstox Trader' : 'Trader');
  const displayInitials = authAccount
    ? computeUserInitials(authAccount.name, 'TR')
    : userProfile?.initials?.trim() ||
      computeUserInitials(displayName, upstoxConnected ? 'UP' : 'TR');
  const profileSubtitle = authAccount
    ? `${authAccount.contact}${
        authAccount.upstoxClientId ? ` · ID: ${authAccount.upstoxClientId}` : ''
      }`
    : userProfile?.email ||
      (userProfile?.userId
        ? `Upstox ID: ${userProfile.userId}`
        : upstoxConnected
        ? 'Upstox Live Profile'
        : 'Guest Session · Free Preview');

  const tradeMenuRef = useRef<HTMLDivElement | null>(null);
  const analyseMenuRef = useRef<HTMLDivElement | null>(null);
  const profileContainerRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const clearHoverTimer = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        openMenu === 'TRADE' &&
        tradeMenuRef.current &&
        !tradeMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
      if (
        openMenu === 'ANALYSE' &&
        analyseMenuRef.current &&
        !analyseMenuRef.current.contains(target)
      ) {
        setOpenMenu(null);
      }
      if (
        profileOpen &&
        profileContainerRef.current &&
        !profileContainerRef.current.contains(target)
      ) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      clearHoverTimer();
    };
  }, [openMenu, profileOpen]);

  const handleOpenDropdown = (which: 'TRADE' | 'ANALYSE') => {
    clearHoverTimer();
    setOpenMenu(which);
  };

  const handleScheduleClose = () => {
    clearHoverTimer();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setOpenMenu(null);
    }, 150);
  };

  const handlePickTradeTool = (tool: TradeSubTool) => {
    clearHoverTimer();
    setOpenMenu(null);
    onSelectTradeTool(tool);
  };

  const handlePickAnalyseTool = (tool: AnalyseSubTool) => {
    clearHoverTimer();
    setOpenMenu(null);
    onSelectAnalyseTool(tool);
  };

  const renderTradeItem = (item: TradeMenuItem) => {
    const isSelected = activeTab === 'TRADE' && activeTradeTool === item.key;

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handlePickTradeTool(item.key)}
        className={`group flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-all ${
          isSelected
            ? 'border-blue-500/60 bg-blue-600/15 ring-1 ring-blue-500/20'
            : 'border-transparent hover:border-slate-700 hover:bg-[#162033]'
        }`}
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#090D16] group-hover:border-blue-500/50">
          {item.icon}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[13px] font-semibold ${
                isSelected ? 'text-blue-400' : 'text-slate-100 group-hover:text-blue-400'
              }`}
            >
              {item.title}
            </span>
            {item.badge?.variant === 'popular' && (
              <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                {item.badge.text}
              </span>
            )}
            {item.badge?.variant === 'new' && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">
                {item.badge.text}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
            {item.description}
          </p>
        </div>
      </button>
    );
  };

  const renderAnalyseItem = (item: AnalyseMenuItem) => {
    const isSelected =
      (item.key === 'OPTION_CHAIN' && activeTab === 'OPTION_CHAIN') ||
      (activeTab === 'ANALYSE' && activeAnalyseTool === item.key);

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => handlePickAnalyseTool(item.key)}
        className={`group flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-all ${
          isSelected
            ? 'border-blue-500/60 bg-blue-600/15 ring-1 ring-blue-500/20'
            : 'border-transparent hover:border-slate-700 hover:bg-[#162033]'
        }`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#090D16] group-hover:border-blue-500/50">
          {item.icon}
        </span>
        <span
          className={`text-[13px] font-medium ${
            isSelected ? 'font-semibold text-blue-400' : 'text-slate-200 group-hover:text-blue-400'
          }`}
        >
          {item.title}
        </span>
        {item.badge && (
          <span className="ml-auto shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  const navTabs: {
    key: NavTabKey;
    label: string;
    isNew?: boolean;
    count?: number;
    dropdown?: 'TRADE' | 'ANALYSE';
  }[] = [
    { key: 'HOME', label: 'Screeners' },
    { key: 'OPTION_CHAIN', label: 'Option Chain' },
    { key: 'TRADE', label: 'Trade', dropdown: 'TRADE' },
    {
      key: 'ANALYSE',
      label: 'Analyse',
      dropdown: 'ANALYSE',
      count: activeLegsCount > 0 ? activeLegsCount : undefined,
    },
    { key: 'WATCHLIST', label: 'Watchlist', isNew: true },
    { key: 'POSITIONS', label: 'Positions' },
    {
      key: 'ORDERS',
      label: 'Orders',
      count: ordersCount > 0 ? ordersCount : undefined,
    },
  ];

  return (
    <header className="sticky top-0 z-50 shrink-0 w-full max-w-full overflow-x-clip border-b border-slate-800 bg-[#0B111C] text-slate-100">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 md:flex-nowrap md:gap-4 md:px-6 md:py-2.5">
        {/* Left: Custom Orange Geometric Bull + Rising Candlestick Curve SVG + OPTION CHALISA */}
        <div className="flex min-w-0 items-center gap-4 lg:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setOpenMenu(null);
              setMobileMenuOpen(false);
              onChangeTab('HOME');
            }}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:gap-2.5"
          >
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="h-7 w-7 shrink-0 sm:h-8 sm:w-8 md:h-9 md:w-9"
            >
              {/* Geometric Bull Silhouette in Vibrant Orange */}
              <path
                d="M6 12.5L9.5 7.5L13.5 10.5H20.5L24.5 7.5L28 12.5L24.5 16.5L22.5 22.5H13.5L11.5 16.5L6 12.5Z"
                fill="#1E1B18"
                stroke="#F97316"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Bull Geometric Horn & Brow Facets */}
              <path
                d="M11.5 13.5L17 16L22.5 13.5"
                stroke="#EA580C"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Rising Candlestick Bars */}
              <rect x="7" y="25" width="3" height="5" rx="0.5" fill="#FB923C" />
              <rect x="13" y="23" width="3" height="7" rx="0.5" fill="#F97316" />
              <rect x="19" y="20" width="3" height="10" rx="0.5" fill="#EA580C" />
              <rect x="25" y="16" width="3" height="14" rx="0.5" fill="#16A34A" />
              {/* Rising Candlestick Curve */}
              <path
                d="M5.5 28.5L13 24.5L20 20.5L29.5 12.5"
                stroke="#EA580C"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M25.5 12.5H29.5V16.5"
                stroke="#EA580C"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-display text-sm font-extrabold tracking-wide text-[#F97316] sm:text-base md:text-lg">
              OPTION CHALISA
            </span>
          </a>

          {/* Navigation Tabs */}
          <nav
            aria-label="Primary sections"
            className="hidden lg:flex items-center gap-6"
          >
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.key;

              if (tab.dropdown === 'TRADE') {
                const isOpen = openMenu === 'TRADE';
                return (
                  <div
                    key={tab.key}
                    ref={tradeMenuRef}
                    onMouseEnter={() => handleOpenDropdown('TRADE')}
                    onMouseLeave={handleScheduleClose}
                    className="relative"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      onClick={() => setOpenMenu(isOpen ? null : 'TRADE')}
                      className={`relative inline-flex items-center gap-1 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isActive || isOpen
                          ? 'text-blue-400 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-blue-500"
                        />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        role="menu"
                        aria-label="Trade tools menu"
                        onMouseEnter={() => handleOpenDropdown('TRADE')}
                        onMouseLeave={handleScheduleClose}
                        className="absolute -left-24 top-full z-50 w-[900px] max-w-[calc(100vw-2rem)] pt-2"
                      >
                        <div className="rounded-xl border border-slate-700 bg-[#0F1623] p-5 shadow-2xl">
                          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:divide-x md:divide-slate-800">
                            <div className="space-y-1.5">
                              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Core Trading Tools
                              </div>
                              {TRADE_COL_1.map(renderTradeItem)}
                            </div>

                            <div className="space-y-1.5 md:pl-5">
                              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Portfolio &amp; Discipline
                              </div>
                              {TRADE_COL_2.map(renderTradeItem)}
                            </div>

                            <div className="space-y-1.5 md:pl-5">
                              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Learning &amp; Verified P&amp;L
                              </div>
                              {TRADE_COL_3.map(renderTradeItem)}
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1.5">
                              <BookOpen className="h-3.5 w-3.5 text-blue-400" />
                              <span>
                                All tools sync live with your active{' '}
                                <strong className="text-slate-100">{symbol}</strong>{' '}
                                option chain (1 Lot = {getLotSize(symbol)} Qty).
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              Press Esc to close
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              if (tab.dropdown === 'ANALYSE') {
                const isOpen = openMenu === 'ANALYSE';
                return (
                  <div
                    key={tab.key}
                    ref={analyseMenuRef}
                    onMouseEnter={() => handleOpenDropdown('ANALYSE')}
                    onMouseLeave={handleScheduleClose}
                    className="relative"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      onClick={() => setOpenMenu(isOpen ? null : 'ANALYSE')}
                      className={`relative inline-flex items-center gap-1 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isActive || isOpen
                          ? 'text-blue-400 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span className="font-mono text-[11px] font-semibold text-blue-400">
                          ({tab.count})
                        </span>
                      )}
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-blue-500"
                        />
                      )}
                    </button>

                    {isOpen && (
                      <div
                        role="menu"
                        aria-label="Analyse tools menu"
                        onMouseEnter={() => handleOpenDropdown('ANALYSE')}
                        onMouseLeave={handleScheduleClose}
                        className="absolute -left-28 top-full z-50 w-[860px] max-w-[calc(100vw-2rem)] pt-2"
                      >
                        <div className="rounded-xl border border-slate-700 bg-[#0F1623] p-5 shadow-2xl">
                          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:divide-x md:divide-slate-800">
                            {/* Column 1: Tools to predict direction */}
                            <div className="space-y-1">
                              <div className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Tools to predict direction
                              </div>
                              {ANALYSE_COL_1.map(renderAnalyseItem)}
                            </div>

                            {/* Column 2: Find great trades */}
                            <div className="space-y-1 md:pl-5">
                              <div className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Find great trades
                              </div>
                              {ANALYSE_COL_2.map(renderAnalyseItem)}
                            </div>

                            {/* Column 3: Others */}
                            <div className="space-y-1 md:pl-5">
                              <div className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Others
                              </div>
                              {ANALYSE_COL_3.map(renderAnalyseItem)}
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                            <span>
                              Analytics computed on live / simulated{' '}
                              <strong className="text-slate-100">{symbol}</strong>{' '}
                              option chain data.
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              Press Esc to close
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onChangeTab(tab.key);
                  }}
                  className={`relative inline-flex items-center gap-1.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded ${
                    isActive
                      ? 'text-blue-400 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.isNew && (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-orange-400">
                      New
                    </span>
                  )}
                  {tab.count !== undefined && (
                    <span className="font-mono text-[11px] font-semibold text-blue-400">
                      ({tab.count})
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-blue-500"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Hybrid Mode Status + Connect Upstox, Sound, OI Alerts Bell, and User Profile Badge */}
        <div
          ref={profileContainerRef}
          className="relative flex w-full flex-wrap items-center justify-between gap-2 md:w-auto md:flex-nowrap md:justify-end shrink-0"
        >
          {/* Mode + Broker Status Group (always clearly visible on mobile without overflow) */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {onChangeTradingMode && (
              <div
                role="group"
                aria-label="Trading mode selector"
                title={
                  tradingMode === 'live'
                    ? 'LIVE Mode — Trade All sends real broker orders after confirmation'
                    : 'VIRTUAL Mode — Trade All executes paper orders only'
                }
                className="inline-flex items-center rounded-lg border border-slate-700 bg-[#090D16] p-0.5 text-[11px] font-bold tracking-wide shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={tradingMode === 'virtual'}
                  onClick={() => onChangeTradingMode('virtual')}
                  className={`min-h-[34px] rounded-md px-2.5 py-1 transition-colors whitespace-nowrap md:min-h-0 md:px-2 md:text-[10px] ${
                    tradingMode === 'virtual'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  VIRTUAL
                </button>
                <button
                  type="button"
                  aria-pressed={tradingMode === 'live'}
                  onClick={() => onChangeTradingMode('live')}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap md:min-h-0 md:px-2 md:text-[10px] ${
                    tradingMode === 'live'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tradingMode === 'live' && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-white"
                    />
                  )}
                  <span>LIVE</span>
                </button>
              </div>
            )}

          {!authAccount && (
            <div className="hidden md:inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#131C2E] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                <span>Login</span>
              </button>
              <button
                type="button"
                onClick={onOpenSignUp}
                className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-orange-500 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Up</span>
              </button>
            </div>
          )}

          {upstoxConnected ? (
            <div className="inline-flex min-h-[36px] max-w-full items-center overflow-hidden rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-semibold whitespace-nowrap shrink-0 md:min-h-0">
              <span className="inline-flex items-center gap-1.5 px-2 py-1 text-emerald-300 sm:px-2.5">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
                />
                <span className="hidden sm:inline">Upstox Connected</span>
                <span className="sm:hidden">Connected</span>
              </span>
              <button
                type="button"
                onClick={onDisconnectUpstox}
                title="Disconnect Upstox session and return to Free Preview Feed"
                className="inline-flex min-h-[36px] items-center gap-1 border-l border-emerald-500/30 bg-[#090D16]/70 px-2 py-1 text-slate-300 transition-colors hover:bg-rose-500/15 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:px-2.5 md:min-h-0"
              >
                <Unplug className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Disconnect</span>
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <span
                title="Free delayed NSE candles & scanner previews active — connect Upstox for live tick & option chain"
                className="hidden 2xl:inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 whitespace-nowrap"
              >
                <span>Free Preview Feed</span>
              </span>
              <button
                type="button"
                onClick={onConnectUpstox}
                disabled={isConnectingUpstox}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-wait disabled:opacity-70 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:px-3 md:min-h-0"
              >
                {isConnectingUpstox ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isConnectingUpstox ? 'Connecting...' : 'Connect Upstox'}</span>
              </button>
            </div>
          )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">

          <button
            type="button"
            onClick={onToggleOiSound}
            aria-pressed={oiSoundEnabled}
            title={
              !isNseMarketOpen
                ? 'Market Closed — Alert sounds paused until 09:15 AM IST'
                : oiSoundEnabled
                ? 'OI Alert Sound: ON'
                : 'OI Alert Sound: OFF'
            }
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              !isNseMarketOpen
                ? 'border-slate-700 bg-[#131C2E] text-slate-400 hover:bg-[#182236]'
                : oiSoundEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-slate-700 bg-[#131C2E] text-slate-300 hover:bg-[#182236]'
            }`}
          >
            {oiSoundEnabled && isNseMarketOpen ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">
              {oiSoundEnabled ? 'Sound ON' : 'Sound OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenOiAlerts}
            aria-label={`Open OI Alerts (${oiUnreadCount} unread)${
              !isNseMarketOpen ? ' - Market Closed — Alerts Paused' : ''
            }`}
            title={
              !isNseMarketOpen
                ? 'Market Closed — Alerts Paused (NSE Mon–Fri, 09:15 AM – 03:30 PM IST)'
                : !isLiveFeedActive
                ? 'Live Feed Inactive — Alerts Paused'
                : 'Live OI Drop Alerts Active'
            }
            className={`relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              !isNseMarketOpen || !isLiveFeedActive
                ? 'border-slate-700 bg-[#131C2E] text-slate-300 hover:bg-[#182236]'
                : oiUnreadCount > 0
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                : 'border-slate-700 bg-[#131C2E] text-slate-200 hover:bg-[#182236]'
            }`}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">OI Alerts</span>
            {!isNseMarketOpen ? (
              <span className="hidden 2xl:inline rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                Paused
              </span>
            ) : !isLiveFeedActive ? (
              <span className="hidden 2xl:inline rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                Live Off
              </span>
            ) : null}
            {oiUnreadCount > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white">
                {oiUnreadCount > 99 ? '99+' : oiUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            aria-expanded={profileOpen}
            aria-label={`User profile menu (${displayName})`}
            title={displayName}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] py-1 pl-1 pr-2 transition-colors hover:border-slate-600 hover:bg-[#182236] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:gap-2 sm:pr-2.5 md:min-h-0"
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-white ${
                hasActiveSession ? 'bg-blue-600' : 'bg-slate-700'
              }`}
            >
              {displayInitials}
            </span>
            <span className="hidden xl:inline max-w-[115px] truncate text-xs font-semibold text-slate-200">
              {displayName}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              setMobileMenuOpen((prev) => !prev);
            }}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close mobile menu' : 'Open mobile menu'}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-[#131C2E] p-1.5 text-slate-200 hover:border-slate-500 hover:text-white md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          </div>

          {profileOpen && (
            <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-slate-700 bg-[#0F1623] p-3 shadow-2xl">
              <div className="flex items-center gap-2.5 border-b border-slate-800 pb-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white ${
                    hasActiveSession ? 'bg-blue-600' : 'bg-slate-700'
                  }`}
                >
                  {displayInitials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-100">
                    {displayName}
                  </div>
                  <div className="truncate text-[11px] text-slate-400">
                    {profileSubtitle}
                  </div>
                </div>
              </div>
              <div className="mt-2 space-y-1">
                {!authAccount && (
                  <div className="grid grid-cols-2 gap-1.5 pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenLogin();
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-blue-500 hover:text-white"
                    >
                      <LogIn className="h-3.5 w-3.5 text-blue-400" />
                      <span>Login</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenSignUp();
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-500"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Sign Up</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenAccountsList();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:bg-[#182236]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-blue-400" />
                    <span>Registered Accounts</span>
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                    {registeredAccountsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:bg-[#182236]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                  <span>Feed &amp; WebSocket Settings</span>
                </button>
                <div className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] text-emerald-400">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>
                    {symbol} Lot Size: {getLotSize(symbol)} Qty
                  </span>
                </div>
                <div className="mt-1.5 border-t border-slate-800 pt-1.5 space-y-1">
                  {!upstoxConnected && (
                    <button
                      type="button"
                      disabled={isConnectingUpstox}
                      onClick={() => {
                        setProfileOpen(false);
                        onConnectUpstox();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-400 transition-colors hover:bg-blue-500/10 disabled:opacity-60"
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isConnectingUpstox ? 'Connecting...' : 'Login with Upstox'}
                      </span>
                    </button>
                  )}
                  {hasActiveSession && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-400 transition-colors hover:bg-rose-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Logout</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Mobile Navigation Drawer (< md) */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-label="Mobile navigation menu"
          className="max-h-[75dvh] overflow-y-auto border-t border-slate-800 bg-[#0F1623] px-3 py-3 md:hidden"
        >
          {!authAccount && (
            <div className="mb-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenLogin();
                }}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-2 text-sm font-semibold text-slate-200"
              >
                <LogIn className="h-4 w-4 text-blue-400" aria-hidden="true" />
                <span>Login</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSignUp();
                }}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-sm font-semibold text-white"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Sign Up</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={`drawer-${tab.key}`}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (tab.key === 'TRADE') {
                      onSelectTradeTool(activeTradeTool);
                    } else if (tab.key === 'ANALYSE') {
                      onSelectAnalyseTool(activeAnalyseTool);
                    } else {
                      onChangeTab(tab.key);
                    }
                  }}
                  className={`flex min-h-[42px] items-center justify-between rounded-lg border px-3 py-2 text-left text-sm font-medium ${
                    isActive
                      ? 'border-blue-500/60 bg-blue-600/20 text-blue-300 font-semibold'
                      : 'border-slate-800 bg-[#131C2E]/70 text-slate-200'
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  {tab.isNew && (
                    <span className="text-[10px] font-bold uppercase text-orange-400">
                      New
                    </span>
                  )}
                  {tab.count !== undefined && (
                    <span className="font-mono text-xs text-blue-400">
                      ({tab.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Trade Tools
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {[...TRADE_COL_1, ...TRADE_COL_2, ...TRADE_COL_3].map((item) => {
                const isSelected = activeTab === 'TRADE' && activeTradeTool === item.key;
                return (
                  <button
                    key={`mob-trade-${item.key}`}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handlePickTradeTool(item.key);
                    }}
                    className={`flex min-h-[42px] items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm ${
                      isSelected
                        ? 'border-blue-500/60 bg-blue-600/15 font-semibold text-blue-300'
                        : 'border-slate-800/80 bg-[#0B111C] text-slate-200'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Analyse Tools
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {[...ANALYSE_COL_1, ...ANALYSE_COL_2, ...ANALYSE_COL_3].map((item) => {
                const isSelected =
                  (item.key === 'OPTION_CHAIN' && activeTab === 'OPTION_CHAIN') ||
                  (activeTab === 'ANALYSE' && activeAnalyseTool === item.key);
                return (
                  <button
                    key={`mob-analyse-${item.key}`}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handlePickAnalyseTool(item.key);
                    }}
                    className={`flex min-h-[42px] items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm ${
                      isSelected
                        ? 'border-blue-500/60 bg-blue-600/15 font-semibold text-blue-300'
                        : 'border-slate-800/80 bg-[#0B111C] text-slate-200'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Compact Horizontally Scrollable Nav */}
      <div className="flex items-center gap-4 overflow-x-auto whitespace-nowrap border-t border-slate-800 px-3 py-1.5 lg:hidden">
        {navTabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                if (tab.key === 'TRADE') {
                  onSelectTradeTool(activeTradeTool);
                } else if (tab.key === 'ANALYSE') {
                  onSelectAnalyseTool(activeAnalyseTool);
                } else {
                  onChangeTab(tab.key);
                }
              }}
              className={`inline-flex min-h-[36px] items-center py-1 text-xs font-medium whitespace-nowrap shrink-0 md:min-h-0 ${
                isActive ? 'text-blue-400 font-semibold' : 'text-slate-400'
              }`}
            >
              {tab.label}
              {tab.isNew ? ' New' : ''}
            </button>
          );
        })}
      </div>
    </header>
  );
};
