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
  LogOut,
  PlayCircle,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Table2,
  TrendingUp,
  Unplug,
  UserCheck,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  AnalyseSubTool,
  NavTabKey,
  TradeSubTool,
  UserProfile,
} from '../types/options';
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
  onLogout: () => void;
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
  onLogout,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'TRADE' | 'ANALYSE' | null>(null);

  const hasActiveSession = Boolean(userProfile) || upstoxConnected;
  const displayName =
    userProfile?.name?.trim() || (upstoxConnected ? 'Upstox Trader' : 'Trader');
  const displayInitials =
    userProfile?.initials?.trim() ||
    computeUserInitials(displayName, upstoxConnected ? 'UP' : 'TR');
  const profileSubtitle =
    userProfile?.email ||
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
            ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/20'
            : 'border-transparent hover:border-blue-500 hover:bg-blue-50/35'
        }`}
      >
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 group-hover:border-blue-200 group-hover:bg-white">
          {item.icon}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[13px] font-semibold ${
                isSelected ? 'text-blue-700' : 'text-slate-900 group-hover:text-blue-700'
              }`}
            >
              {item.title}
            </span>
            {item.badge?.variant === 'popular' && (
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
                {item.badge.text}
              </span>
            )}
            {item.badge?.variant === 'new' && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                {item.badge.text}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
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
            ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/20'
            : 'border-transparent hover:border-blue-500 hover:bg-blue-50/35'
        }`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 group-hover:border-blue-200 group-hover:bg-white">
          {item.icon}
        </span>
        <span
          className={`text-[13px] font-medium ${
            isSelected ? 'font-semibold text-blue-700' : 'text-slate-800 group-hover:text-blue-700'
          }`}
        >
          {item.title}
        </span>
        {item.badge && (
          <span className="ml-auto shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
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
    <header className="relative z-50 w-full border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-6 px-4 py-2.5 sm:px-6">
        {/* Left: Custom Orange Geometric Bull + Rising Candlestick Curve SVG + OPTION CHALISA */}
        <div className="flex items-center gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setOpenMenu(null);
              onChangeTab('OPTION_CHAIN');
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              {/* Geometric Bull Silhouette in Vibrant Orange */}
              <path
                d="M6 12.5L9.5 7.5L13.5 10.5H20.5L24.5 7.5L28 12.5L24.5 16.5L22.5 22.5H13.5L11.5 16.5L6 12.5Z"
                fill="#FFF7ED"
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
            <span className="font-display text-lg font-extrabold tracking-wide text-[#F97316]">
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
                      className={`relative inline-flex items-center gap-1 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive || isOpen
                          ? 'text-blue-600 font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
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
                          className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-blue-600"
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
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
                          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:divide-x md:divide-slate-100">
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

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                              <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                              <span>
                                All tools sync live with your active{' '}
                                <strong className="text-slate-800">{symbol}</strong>{' '}
                                option chain (1 Lot = {getLotSize(symbol)} Qty).
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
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
                      className={`relative inline-flex items-center gap-1 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isActive || isOpen
                          ? 'text-blue-600 font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span className="font-mono text-[11px] font-semibold text-blue-600">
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
                          className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-blue-600"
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
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
                          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:divide-x md:divide-slate-100">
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

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                            <span>
                              Analytics computed on live / simulated{' '}
                              <strong className="text-slate-800">{symbol}</strong>{' '}
                              option chain data.
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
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
                  className={`relative inline-flex items-center gap-1.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                    isActive
                      ? 'text-blue-600 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.isNew && (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-orange-600">
                      New
                    </span>
                  )}
                  {tab.count !== undefined && (
                    <span className="font-mono text-[11px] font-semibold text-blue-600">
                      ({tab.count})
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-blue-600"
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
          className="relative flex items-center gap-2 shrink-0"
        >
          {upstoxConnected ? (
            <div className="inline-flex items-center overflow-hidden rounded-full border border-emerald-200 bg-emerald-50 text-[11px] font-semibold whitespace-nowrap shrink-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-emerald-800">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                />
                <span>Upstox Live Connected</span>
              </span>
              <button
                type="button"
                onClick={onDisconnectUpstox}
                title="Disconnect Upstox session and return to Free Preview Feed"
                className="inline-flex items-center gap-1 border-l border-emerald-200 bg-white/80 px-2.5 py-1 text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Unplug className="h-3 w-3" aria-hidden="true" />
                <span>Disconnect</span>
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <span
                title="Free delayed NSE candles & scanner previews active — connect Upstox for live tick & option chain"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-amber-500"
                />
                <span>Free Preview Feed</span>
              </span>
              <button
                type="button"
                onClick={onConnectUpstox}
                disabled={isConnectingUpstox}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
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
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              !isNseMarketOpen
                ? 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200'
                : oiSoundEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {oiSoundEnabled && isNseMarketOpen ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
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
            className={`relative inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              !isNseMarketOpen || !isLiveFeedActive
                ? 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                : oiUnreadCount > 0
                ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>OI Alerts</span>
            {!isNseMarketOpen ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                <span className="hidden xl:inline">Market Closed — Alerts Paused</span>
                <span className="xl:hidden">Paused</span>
              </span>
            ) : !isLiveFeedActive ? (
              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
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
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1 pr-2.5 transition-colors hover:border-slate-300 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white ${
                hasActiveSession ? 'bg-blue-600' : 'bg-slate-600'
              }`}
            >
              {displayInitials}
            </span>
            <span className="hidden xl:inline max-w-[115px] truncate text-xs font-semibold text-slate-700">
              {displayName}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-11 z-50 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                    hasActiveSession ? 'bg-blue-600' : 'bg-slate-600'
                  }`}
                >
                  {displayInitials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-slate-900">
                    {displayName}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {profileSubtitle}
                  </div>
                </div>
              </div>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                  <span>Feed &amp; WebSocket Settings</span>
                </button>
                <div className="flex items-center gap-2 px-2.5 py-1.5 text-[11px] text-emerald-700">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>
                    {symbol} Lot Size: {getLotSize(symbol)} Qty
                  </span>
                </div>
                <div className="mt-1.5 border-t border-slate-100 pt-1.5">
                  {hasActiveSession ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Logout</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isConnectingUpstox}
                      onClick={() => {
                        setProfileOpen(false);
                        onConnectUpstox();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-60"
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isConnectingUpstox ? 'Connecting...' : 'Login with Upstox'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Compact Nav */}
      <div className="flex items-center gap-4 overflow-x-auto border-t border-slate-100 px-4 py-1.5 lg:hidden">
        {navTabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                if (tab.key === 'TRADE') {
                  onSelectTradeTool(activeTradeTool);
                } else if (tab.key === 'ANALYSE') {
                  onSelectAnalyseTool(activeAnalyseTool);
                } else {
                  onChangeTab(tab.key);
                }
              }}
              className={`py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                isActive ? 'text-blue-600 font-semibold' : 'text-slate-600'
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
