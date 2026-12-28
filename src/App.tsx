import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { MarketStrip } from './components/MarketStrip';
import { OptionChainTable } from './components/OptionChainTable';
import { StrategyBuilder } from './components/StrategyBuilder';
import { PayoffChart } from './components/PayoffChart';
import { FeedConfigModal } from './components/FeedConfigModal';
import { FooterBar } from './components/FooterBar';
import { BasketDrawer } from './components/BasketDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingChartWindow } from './components/FloatingChartWindow';
import { OiAlertToast } from './components/OiAlertToast';
import { OiAlertsDrawer } from './components/OiAlertsDrawer';
import {
  ChartSelectionTarget,
  LiveCandlestickChart,
} from './components/LiveCandlestickChart';
import {
  OrdersView,
  PositionsView,
  WatchlistView,
} from './components/SecondaryViews';
import {
  DraftPortfoliosView,
  EasyOptionsView,
  ExpiryTradesView,
  LearnOptionsView,
  MindfulTradingView,
  StrategyWizardView,
  VerifiedPnlView,
} from './components/TradeSubViews';
import {
  FiiDiiDataView,
  HeatmapView,
  IVChartView,
  MarketAnalysisView,
  MultiStraddleStrangleView,
  MultiStrikeOIView,
  OpenInterestView,
  StockDataView,
  StockMarketCalendarView,
  TechnicalSignalsView,
} from './components/AnalyseSubViews';
import { CustomScannerView } from './components/CustomScannerView';
import { DarkScreenerHomeView } from './components/DarkScreenerHomeView';
import { AuthModal, RegisteredAccountsModal } from './components/AuthModals';
import { LiveOrderConfirmModal } from './components/LiveOrderConfirmModal';
import {
  INITIAL_FUT_PRICE,
  INITIAL_INDIA_VIX,
  INITIAL_IVP,
  INITIAL_NIFTY_PREV_CLOSE,
  INITIAL_NIFTY_SPOT,
  buildDefaultExpiries,
  generateInitialOptionChain,
  stepSimulatedChain,
} from './data/mockNiftyChain';
import {
  AnalyseSubTool,
  ChainViewMode,
  DraftPortfolio,
  ExpiryOption,
  FeedConfig,
  FeedMode,
  HighlightedStrikeTarget,
  LiveChainSnapshot,
  LiveConnectionStatus,
  LiveQuoteSnapshot,
  NavTabKey,
  OiAlertConfig,
  OiDropAlert,
  OptionChainRow,
  OptionType,
  OrderRecord,
  StrategyLeg,
  StrategyPresetKey,
  TradeSide,
  TradeSubTool,
  TradingMode,
  UserProfile,
} from './types/options';
import {
  calculateMaxPain,
  computeStrategyMetrics,
  createPresetStrategy,
  getATMStrike,
} from './utils/strategyMath';
import {
  computeSafePCR,
  isRateLimitedErrorMessage,
  normalizeExpiryToIso,
  parseBackendExpiries,
  parseIncomingFeedPayload,
} from './utils/feedParser';
import { fetchCandlesWithCache } from './utils/chartEngine';
import {
  DEFAULT_OI_ALERT_CONFIG,
  NseMarketStatus,
  OI_ALERT_INDEX_LIST,
  SeenOiAlertRecord,
  deriveOiAlertsRestUrl,
  deriveOiAlertsWsUrl,
  detectChainOiDrops,
  formatIstTimestamp,
  getNseMarketStatus,
  isNseMarketOpenIst,
  matchesOiDropConfig,
  parseBackendOiAlertPayload,
  playOiDropChime,
} from './utils/oiAlertEngine';
import {
  BUILTIN_FNO_INSTRUMENTS,
  FnoInstrument,
  getBuiltinInstrument,
  mergeFnoInstruments,
  parseBackendInstruments,
  registerRuntimeInstruments,
} from './data/fnoInstruments';
import {
  buildBackendHeaders,
  clearBackendRateLimit,
  clearStoredUpstoxSessionId,
  clearStoredUpstoxToken,
  clearStoredUserProfile,
  consumeUpstoxAuthFromHash,
  deriveOptionChainWsUrl,
  exchangeUpstoxSessionCode,
  fetchUpstoxUserProfile,
  getBackendRateLimitInfo,
  getBackendRateLimitRemainingMs,
  getDefaultBackendRestUrl,
  getStoredFeedConfig,
  getStoredTradingMode,
  getStoredUpstoxLoggedOut,
  getStoredUpstoxSessionId,
  getStoredUpstoxToken,
  getStoredUserForcedMock,
  getStoredUserProfile,
  isRateLimitStatus,
  logoutBackendSession,
  normalizeRestBaseUrl,
  noteBackendRateLimit,
  placeLiveBrokerOrders,
  requestUpstoxLoginUrl,
  resolveActiveUpstoxSessionId,
  restoreBackendUpstoxSession,
  runWithInFlightDedupe,
  sanitizeWebSocketUrl,
  setStoredFeedConfig,
  setStoredTradingMode,
  setStoredUpstoxLoggedOut,
  setStoredUpstoxSessionId,
  setStoredUpstoxToken,
  setStoredUserForcedMock,
  setStoredUserProfile,
  subscribeBackendRateLimit,
} from './utils/backendConfig';
import {
  RegisteredAccountPublic,
  deleteRegisteredAccount,
  getCurrentAuthAccount,
  loadRegisteredAccounts,
  logoutLocalAccount,
  toggleRegisteredAccountStatus,
} from './utils/authAccounts';

const INITIAL_NIFTY_EXPIRIES = buildDefaultExpiries('NIFTY');

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabKey>('HOME');
  const [symbol, setSymbol] = useState<string>('NIFTY');
  const [fnoInstruments, setFnoInstruments] = useState<FnoInstrument[]>(
    BUILTIN_FNO_INSTRUMENTS
  );
  const [backendInstrumentsSynced, setBackendInstrumentsSynced] =
    useState<boolean>(false);
  const [expiries, setExpiries] = useState<ExpiryOption[]>(INITIAL_NIFTY_EXPIRIES);
  const [selectedExpiryId, setSelectedExpiryId] = useState<string>(
    INITIAL_NIFTY_EXPIRIES[0].id
  );

  // Footer View Controls
  const [chainViewMode, setChainViewMode] = useState<ChainViewMode>('LTP');
  const [showOIBars, setShowOIBars] = useState<boolean>(true);
  const [showIVColumn, setShowIVColumn] = useState<boolean>(true);
  const [perLot, setPerLot] = useState<boolean>(false);
  const [strikeSearch, setStrikeSearch] = useState<string>('');

  const selectedExpiry = useMemo(
    () => expiries.find((e) => e.id === selectedExpiryId) || expiries[0],
    [expiries, selectedExpiryId]
  );

  const [market, setMarket] = useState<{
    spot: number;
    prevClose: number;
    futPrice: number;
    indiaVix: number;
    ivp: number;
    pcrOverride?: number;
    maxPainOverride?: number;
    chain: OptionChainRow[];
  }>(() => ({
    spot: INITIAL_NIFTY_SPOT,
    prevClose: INITIAL_NIFTY_PREV_CLOSE,
    futPrice: INITIAL_FUT_PRICE,
    indiaVix: INITIAL_INDIA_VIX,
    ivp: INITIAL_IVP,
    chain: generateInitialOptionChain(INITIAL_NIFTY_SPOT, INITIAL_NIFTY_EXPIRIES[0]),
  }));

  const { spot, prevClose, futPrice, indiaVix, ivp, pcrOverride, maxPainOverride, chain } =
    market;

  const [tradeSubTool, setTradeSubTool] = useState<TradeSubTool>('STRATEGY_BUILDER');
  const [analyseSubTool, setAnalyseSubTool] = useState<AnalyseSubTool>('OPEN_INTEREST');
  const [candleChartTarget, setCandleChartTarget] =
    useState<ChartSelectionTarget | null>(null);
  const [isFloatingChartOpen, setIsFloatingChartOpen] = useState<boolean>(false);
  const [isFloatingChartMinimized, setIsFloatingChartMinimized] =
    useState<boolean>(false);
  const [isFloatingChartMaximized, setIsFloatingChartMaximized] =
    useState<boolean>(false);
  const [alwaysChartFullscreen, setAlwaysChartFullscreen] = useState<boolean>(
    () => {
      try {
        return window.localStorage.getItem('option_chalisa_chart_fullscreen') === '1';
      } catch {
        return false;
      }
    }
  );
  const [legs, setLegs] = useState<StrategyLeg[]>([]);
  const [isBasketOpen, setIsBasketOpen] = useState<boolean>(false);
  const [showChainInTrade, setShowChainInTrade] = useState<boolean>(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tradingMode, setTradingMode] = useState<TradingMode>(() =>
    getStoredTradingMode()
  );
  const [isLiveConfirmOpen, setIsLiveConfirmOpen] = useState<boolean>(false);
  const [isPlacingLiveOrder, setIsPlacingLiveOrder] = useState<boolean>(false);
  const [liveOrderError, setLiveOrderError] = useState<string | null>(null);
  const [liveOrderIdempotencyKey, setLiveOrderIdempotencyKey] =
    useState<string>('');
  const [draftPortfolios, setDraftPortfolios] = useState<DraftPortfolio[]>(() => [
    {
      id: 'draft-initial-1',
      name: 'NIFTY Weekly Range Iron Condor',
      symbol: 'NIFTY',
      createdAt: 'Today, 09:30',
      mode: 'virtual',
      legs: createPresetStrategy(
        'IRON_CONDOR',
        generateInitialOptionChain(INITIAL_NIFTY_SPOT, INITIAL_NIFTY_EXPIRIES[0]),
        INITIAL_NIFTY_SPOT,
        INITIAL_NIFTY_EXPIRIES[0].id,
        'NIFTY'
      ),
    },
  ]);

  const [upstoxToken, setUpstoxToken] = useState<string>(() => {
    const hashAuth = consumeUpstoxAuthFromHash();
    if (hashAuth.token) {
      return hashAuth.token;
    }
    if (getStoredUpstoxLoggedOut() && !hashAuth.code && !hashAuth.sessionId) {
      return '';
    }
    return getStoredUpstoxToken() || getStoredFeedConfig()?.apiToken || '';
  });
  const [upstoxSessionId, setUpstoxSessionId] = useState<string>(() => {
    const hashAuth = consumeUpstoxAuthFromHash();
    if (hashAuth.sessionId) {
      return hashAuth.sessionId;
    }
    if (getStoredUpstoxLoggedOut() && !hashAuth.code && !hashAuth.token) {
      return '';
    }
    return getStoredUpstoxSessionId();
  });
  const [isExchangingSession, setIsExchangingSession] = useState<boolean>(() =>
    Boolean(consumeUpstoxAuthFromHash().code)
  );
  const [backendSessionActive, setBackendSessionActive] = useState<boolean>(() => {
    const hashAuth = consumeUpstoxAuthFromHash();
    if (hashAuth.sessionId || hashAuth.token) return true;
    if (getStoredUpstoxLoggedOut()) return false;
    return (
      Boolean(getStoredUpstoxSessionId()) ||
      getStoredUserProfile()?.source === 'BACKEND_SESSION'
    );
  });
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
    const hashAuth = consumeUpstoxAuthFromHash();
    if (hashAuth.profile) {
      return hashAuth.profile;
    }
    if (getStoredUpstoxLoggedOut() && !hashAuth.code && !hashAuth.token && !hashAuth.sessionId) {
      return null;
    }
    const storedToken =
      getStoredUpstoxToken() || getStoredFeedConfig()?.apiToken || '';
    const storedSession = getStoredUpstoxSessionId();
    const storedProfile = getStoredUserProfile();
    if (
      storedToken ||
      storedSession ||
      storedProfile?.source === 'BACKEND_SESSION'
    ) {
      return storedProfile;
    }
    return null;
  });
  const [isConnectingUpstox, setIsConnectingUpstox] = useState<boolean>(false);
  const [upstoxAuthError, setUpstoxAuthError] = useState<string | null>(null);
  const [authAccount, setAuthAccount] = useState<RegisteredAccountPublic | null>(
    () => getCurrentAuthAccount()
  );
  const [registeredAccounts, setRegisteredAccounts] = useState<
    RegisteredAccountPublic[]
  >(() => loadRegisteredAccounts());
  const [authModalMode, setAuthModalMode] = useState<'LOGIN' | 'SIGNUP' | null>(
    null
  );
  const [isAccountsModalOpen, setIsAccountsModalOpen] =
    useState<boolean>(false);

  const [feedMode, setFeedMode] = useState<FeedMode>('MOCK');
  const [isSimRunning, setIsSimRunning] = useState<boolean>(true);
  const [isFeedModalOpen, setIsFeedModalOpen] = useState<boolean>(false);

  const [feedConfig, setFeedConfig] = useState<FeedConfig>(() => {
    const defaultRestUrl = getDefaultBackendRestUrl();
    const stored = getStoredFeedConfig();
    if (stored) {
      const resolvedRest = stored.restUrl || defaultRestUrl;
      const resolvedWs = stored.wsUrl || deriveOptionChainWsUrl(resolvedRest);
      return {
        restUrl: resolvedRest,
        wsUrl: resolvedWs,
        apiToken: getStoredUpstoxLoggedOut() ? '' : stored.apiToken || '',
        clientId: getStoredUpstoxLoggedOut() ? '' : stored.clientId || '',
      };
    }
    return {
      restUrl: defaultRestUrl,
      wsUrl: deriveOptionChainWsUrl(defaultRestUrl),
      apiToken: '',
      clientId: '',
    };
  });
  const [liveStatus, setLiveStatus] = useState<LiveConnectionStatus>('MOCK');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [manualSnapshotBanner, setManualSnapshotBanner] = useState<string | null>(null);
  const [rateLimitCooldownSec, setRateLimitCooldownSec] = useState<number>(0);

  useEffect(() => {
    const syncRateLimit = () => {
      const info = getBackendRateLimitInfo(feedConfig.restUrl);
      setRateLimitCooldownSec(
        info.limited ? Math.ceil(info.remainingMs / 1000) : 0
      );
    };
    syncRateLimit();
    const unsub = subscribeBackendRateLimit(syncRateLimit);
    const timer = window.setInterval(syncRateLimit, 1000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [feedConfig.restUrl]);

  // OI Drop Alert State
  const [oiAlertConfig, setOiAlertConfig] = useState<OiAlertConfig>(() => {
    try {
      const saved = window.localStorage.getItem('option_chalisa_oi_alert_config');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<OiAlertConfig>;
        return {
          minDrop:
            typeof parsed.minDrop === 'number' && parsed.minDrop >= 10_000
              ? parsed.minDrop
              : DEFAULT_OI_ALERT_CONFIG.minDrop,
          maxDrop:
            parsed.maxDrop === null ||
            (typeof parsed.maxDrop === 'number' && parsed.maxDrop > 0)
              ? parsed.maxDrop
              : null,
          soundEnabled:
            typeof parsed.soundEnabled === 'boolean'
              ? parsed.soundEnabled
              : DEFAULT_OI_ALERT_CONFIG.soundEnabled,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_OI_ALERT_CONFIG;
  });
  const [oiAlerts, setOiAlerts] = useState<OiDropAlert[]>([]);
  const [oiToasts, setOiToasts] = useState<OiDropAlert[]>([]);
  const [isOiDrawerOpen, setIsOiDrawerOpen] = useState<boolean>(false);
  const [oiWsConnected, setOiWsConnected] = useState<boolean>(false);
  const [highlightedStrike, setHighlightedStrike] =
    useState<HighlightedStrikeTarget | null>(null);
  const [selectedLegId, setSelectedLegId] = useState<string | null>(null);
  const [nseMarketStatus, setNseMarketStatus] = useState<NseMarketStatus>(() =>
    getNseMarketStatus()
  );

  const [liveQuotesBySymbol, setLiveQuotesBySymbol] = useState<
    Record<string, LiveQuoteSnapshot>
  >({});
  const [liveChainsByKey, setLiveChainsByKey] = useState<
    Record<string, LiveChainSnapshot>
  >({});

  const wsRef = useRef<WebSocket | null>(null);
  const oiWsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const syncSeqRef = useRef<number>(0);
  const userForcedMockRef = useRef<boolean>(getStoredUserForcedMock());
  const liveOiBaselineRef = useRef<Map<string, number>>(new Map());
  const oiSeenMapRef = useRef<Map<string, SeenOiAlertRecord>>(new Map());
  const oiExternalIdsRef = useRef<Set<string>>(new Set());
  const oiToastTimersRef = useRef<Map<string, number>>(new Map());
  const oiAlertConfigRef = useRef<OiAlertConfig>(oiAlertConfig);
  const isOiDrawerOpenRef = useRef<boolean>(isOiDrawerOpen);
  const feedModeRef = useRef<FeedMode>(feedMode);
  const feedConfigRef = useRef<FeedConfig>(feedConfig);
  const expiriesRef = useRef<ExpiryOption[]>(expiries);
  const selectedExpiryRef = useRef(selectedExpiry);
  const symbolRef = useRef(symbol);
  const marketRef = useRef(market);
  const liveQuotesRef = useRef(liveQuotesBySymbol);
  const activeTabRef = useRef(activeTab);
  const tradeSubToolRef = useRef(tradeSubTool);
  const analyseSubToolRef = useRef(analyseSubTool);
  const legsRef = useRef(legs);
  const ordersRef = useRef(orders);
  const draftPortfoliosRef = useRef(draftPortfolios);
  const fnoInstrumentsRef = useRef(fnoInstruments);
  const upstoxSessionIdRef = useRef(upstoxSessionId);

  oiAlertConfigRef.current = oiAlertConfig;
  isOiDrawerOpenRef.current = isOiDrawerOpen;
  feedModeRef.current = feedMode;
  feedConfigRef.current = feedConfig;
  expiriesRef.current = expiries;
  selectedExpiryRef.current = selectedExpiry;
  symbolRef.current = symbol;
  marketRef.current = market;
  liveQuotesRef.current = liveQuotesBySymbol;
  activeTabRef.current = activeTab;
  tradeSubToolRef.current = tradeSubTool;
  analyseSubToolRef.current = analyseSubTool;
  legsRef.current = legs;
  ordersRef.current = orders;
  draftPortfoliosRef.current = draftPortfolios;
  fnoInstrumentsRef.current = fnoInstruments;
  upstoxSessionIdRef.current = upstoxSessionId;

  const upstoxConnected = Boolean(
    upstoxToken.trim() ||
      upstoxSessionId.trim() ||
      feedConfig.apiToken.trim() ||
      backendSessionActive
  );

  const isLiveFeedActive =
    feedMode === 'LIVE' &&
    (liveStatus === 'CONNECTED' || liveStatus === 'REST_POLLING' || oiWsConnected);

  // Consume #upstox_code=... / #upstox_token=... / #upstox_auth_error=... from URL hash and exchange code for session
  useEffect(() => {
    const { code, token, sessionId, authError, profile } =
      consumeUpstoxAuthFromHash();
    if (authError) {
      setUpstoxAuthError(`Upstox login error: ${authError}`);
    }
    if (token) {
      setStoredUpstoxLoggedOut(false);
      setStoredUserForcedMock(false);
      setUpstoxToken(token);
      setBackendSessionActive(true);
      setUpstoxAuthError(null);
      userForcedMockRef.current = false;
    }
    if (sessionId) {
      setStoredUpstoxLoggedOut(false);
      setStoredUserForcedMock(false);
      upstoxSessionIdRef.current = sessionId;
      setUpstoxSessionId(sessionId);
      setBackendSessionActive(true);
      setUpstoxAuthError(null);
      userForcedMockRef.current = false;
    }
    if (profile) {
      setUserProfile(profile);
      setStoredUserProfile(profile);
    }
    if (code) {
      setIsExchangingSession(true);
      setUpstoxAuthError(null);
      userForcedMockRef.current = false;
      let cancelled = false;
      void exchangeUpstoxSessionCode(feedConfigRef.current.restUrl, code).then(
        (exchanged) => {
          if (cancelled) return;
          setIsExchangingSession(false);
          if (!exchanged.ok) {
            setUpstoxAuthError(
              exchanged.error ||
                'Failed to exchange Upstox authorization code for a session.'
            );
            return;
          }
          setBackendSessionActive(true);
          if (exchanged.sessionId) {
            upstoxSessionIdRef.current = exchanged.sessionId;
            setUpstoxSessionId(exchanged.sessionId);
          }
          if (exchanged.token) {
            setUpstoxToken(exchanged.token);
          }
          if (exchanged.profile) {
            setUserProfile(exchanged.profile);
            setStoredUserProfile(exchanged.profile);
          }
        }
      );
      return () => {
        cancelled = true;
      };
    }
  }, []);

  // Sync dynamic user profile from active Upstox session/token or backend cookie session
  useEffect(() => {
    if (isExchangingSession) return;

    const activeAuthToken = (upstoxToken || feedConfig.apiToken).trim();
    const activeSessionId = resolveActiveUpstoxSessionId(upstoxSessionId);
    if (!activeAuthToken && !activeSessionId) {
      setBackendSessionActive(false);
      setUserProfile(null);
      clearStoredUserProfile();
      return;
    }

    let cancelled = false;

    if (activeAuthToken) {
      void fetchUpstoxUserProfile(
        feedConfig.restUrl,
        activeAuthToken,
        feedConfig.clientId,
        activeSessionId
      ).then((loaded) => {
        if (cancelled) return;
        if (!loaded) {
          setUserProfile(null);
          clearStoredUserProfile();
          return;
        }
        setUserProfile((prev) => {
          const prevIsRich =
            Boolean(prev?.source && prev.source !== 'CLIENT_ID');
          const loadedIsGeneric = loaded.source === 'CLIENT_ID';
          if (prevIsRich && loadedIsGeneric) {
            return prev;
          }
          setStoredUserProfile(loaded);
          return loaded;
        });
      });
      return () => {
        cancelled = true;
      };
    }

    const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
    if (!cleanBase || !activeSessionId) {
      if (!activeSessionId) {
        setBackendSessionActive(false);
        setUserProfile(null);
        clearStoredUserProfile();
      }
      return;
    }

    void restoreBackendUpstoxSession(
      cleanBase,
      undefined,
      activeSessionId
    ).then((session) => {
      if (cancelled) return;
      if (session.authenticated) {
        setBackendSessionActive(true);
        if (session.sessionId) {
          upstoxSessionIdRef.current = session.sessionId;
          setStoredUpstoxSessionId(session.sessionId);
          setUpstoxSessionId(session.sessionId);
        }
        if (session.token) {
          setStoredUpstoxToken(session.token);
          setUpstoxToken(session.token);
        }
        if (session.profile) {
          setUserProfile(session.profile);
          setStoredUserProfile(session.profile);
        }
      } else if (session.notFound) {
        setUserProfile(null);
        clearStoredUserProfile();
      } else if (session.reachable) {
        upstoxSessionIdRef.current = '';
        clearStoredUpstoxSessionId();
        setUpstoxSessionId('');
        setBackendSessionActive(false);
        setUserProfile(null);
        clearStoredUserProfile();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    isExchangingSession,
    upstoxToken,
    upstoxSessionId,
    feedConfig.apiToken,
    feedConfig.restUrl,
    feedConfig.clientId,
  ]);

  useEffect(() => {
    const syncClock = () => {
      setNseMarketStatus(getNseMarketStatus());
    };
    syncClock();
    const timer = window.setInterval(syncClock, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const updateOiAlertConfig = useCallback((patch: Partial<OiAlertConfig>) => {
    setOiAlertConfig((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(
          'option_chalisa_oi_alert_config',
          JSON.stringify(next)
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const dismissOiToast = useCallback((id: string) => {
    const timer = oiToastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      oiToastTimersRef.current.delete(id);
    }
    setOiToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushOiAlerts = useCallback((incoming: OiDropAlert[]) => {
    if (incoming.length === 0) return;
    // Guard: only trigger during active Live Feed AND active NSE market hours (Mon-Fri 09:15-15:30 IST)
    if (feedModeRef.current !== 'LIVE') return;
    if (!isNseMarketOpenIst()) return;

    const cfg = oiAlertConfigRef.current;
    const fresh: OiDropAlert[] = [];

    for (const item of incoming) {
      if (item.source === 'MOCK_SIM') continue;
      if (!matchesOiDropConfig(item.dropAmount, cfg)) continue;
      if (oiExternalIdsRef.current.has(item.id)) continue;
      oiExternalIdsRef.current.add(item.id);
      if (oiExternalIdsRef.current.size > 500) {
        const firstKey = oiExternalIdsRef.current.values().next().value;
        if (firstKey) oiExternalIdsRef.current.delete(firstKey);
      }
      fresh.push({
        ...item,
        read: isOiDrawerOpenRef.current,
      });
    }

    if (fresh.length === 0) return;

    setOiAlerts((prev) => [...fresh, ...prev].slice(0, 120));
    setOiToasts((prev) => [...fresh, ...prev].slice(0, 3));

    for (const toastItem of fresh) {
      const timerId = window.setTimeout(() => {
        oiToastTimersRef.current.delete(toastItem.id);
        setOiToasts((prev) => prev.filter((t) => t.id !== toastItem.id));
      }, 7000);
      oiToastTimersRef.current.set(toastItem.id, timerId);
    }

    if (cfg.soundEnabled && isNseMarketOpenIst()) {
      playOiDropChime();
    }
  }, []);

  useEffect(() => {
    const timersMap = oiToastTimersRef.current;
    return () => {
      for (const t of timersMap.values()) {
        window.clearTimeout(t);
      }
      timersMap.clear();
    };
  }, []);

  const atmStrike = useMemo(() => getATMStrike(spot, chain), [spot, chain]);
  const pcr = useMemo(
    () => computeSafePCR(chain, pcrOverride),
    [chain, pcrOverride]
  );
  const maxPain = useMemo(
    () => (maxPainOverride !== undefined ? maxPainOverride : calculateMaxPain(chain)),
    [maxPainOverride, chain]
  );

  const strategyMetrics = useMemo(
    () =>
      computeStrategyMetrics(
        legs,
        chain,
        spot,
        selectedExpiry.daysToExpiry,
        expiries,
        {
          activeExpiryId: selectedExpiry.id,
          liveChainsByKey,
        }
      ),
    [legs, chain, spot, selectedExpiry.daysToExpiry, selectedExpiry.id, expiries, liveChainsByKey]
  );

  const syncLiveCachesFromFeed = useCallback(
    (params: {
      sym: string;
      expiryIso?: string;
      spot: number;
      prevClose: number;
      futPrice: number;
      indiaVix?: number;
      ivp?: number;
      pcr?: number;
      maxPain?: number;
      chain: OptionChainRow[];
      source?: string;
    }) => {
      const symUpper = params.sym.trim().toUpperCase();
      if (!symUpper || !(params.spot > 0)) return;

      const now = Date.now();
      const atm = getATMStrike(params.spot, params.chain);
      const atmRow = params.chain.find((r) => r.strike === atm);
      const atmIvs = atmRow
        ? [atmRow.call.iv, atmRow.put.iv].filter((v) => Number.isFinite(v) && v > 0)
        : [];
      const atmIv =
        atmIvs.length > 0
          ? Number((atmIvs.reduce((a, b) => a + b, 0) / atmIvs.length).toFixed(2))
          : liveQuotesRef.current[symUpper]?.atmIv ?? 15.0;

      const computedPcr =
        params.chain.length > 0
          ? computeSafePCR(params.chain, params.pcr)
          : params.pcr ?? liveQuotesRef.current[symUpper]?.pcr ?? 0;

      const computedMaxPain =
        params.maxPain !== undefined
          ? params.maxPain
          : params.chain.length > 0
          ? calculateMaxPain(params.chain)
          : liveQuotesRef.current[symUpper]?.maxPain;

      const chg = params.spot - params.prevClose;
      let totalCallChg = 0;
      let totalPutChg = 0;
      for (const row of params.chain) {
        totalCallChg += row.call.oiChange;
        totalPutChg += row.put.oiChange;
      }
      const oiBuildup =
        chg >= 0
          ? totalPutChg >= totalCallChg
            ? 'Long Buildup'
            : 'Short Covering'
          : totalCallChg >= totalPutChg
          ? 'Short Buildup'
          : 'Long Unwinding';

      setLiveQuotesBySymbol((prev) => ({
        ...prev,
        [symUpper]: {
          symbol: symUpper,
          spot: params.spot,
          prevClose: params.prevClose,
          futPrice: params.futPrice,
          indiaVix: params.indiaVix ?? prev[symUpper]?.indiaVix,
          ivp: params.ivp ?? prev[symUpper]?.ivp,
          pcr: computedPcr,
          atmStrike: atm,
          atmIv,
          maxPain: computedMaxPain,
          oiBuildup,
          source: params.source ?? prev[symUpper]?.source,
          updatedAt: now,
        },
      }));

      if (params.chain.length > 0) {
        const expIso = params.expiryIso ? normalizeExpiryToIso(params.expiryIso) : '';
        setLiveChainsByKey((prev) => {
          const snap: LiveChainSnapshot = {
            symbol: symUpper,
            expiry: expIso || 'LATEST',
            spot: params.spot,
            prevClose: params.prevClose,
            chain: params.chain,
            updatedAt: now,
          };
          const next = {
            ...prev,
            [`${symUpper}::LATEST`]: snap,
          };
          if (expIso) {
            next[`${symUpper}::${expIso}`] = snap;
          }
          return next;
        });
      }

      if (symUpper === 'INDIAVIX') {
        setMarket((prev) => ({
          ...prev,
          indiaVix: params.spot,
        }));
      } else {
        setFnoInstruments((prev) => {
          let changed = false;
          const next = prev.map((inst) => {
            if (inst.symbol.toUpperCase() !== symUpper) return inst;
            if (
              inst.spot === params.spot &&
              inst.prevClose === params.prevClose &&
              inst.futPrice === params.futPrice
            ) {
              return inst;
            }
            changed = true;
            return {
              ...inst,
              spot: params.spot,
              prevClose: params.prevClose,
              futPrice: params.futPrice,
              ivp: params.ivp ?? inst.ivp,
            };
          });
          return changed ? next : prev;
        });
      }
    },
    []
  );

  const applyParsedFeed = useCallback(
    (
      rawJson: unknown,
      options?: { expectedSymbol?: string; isRestSnapshot?: boolean }
    ): { ok: boolean; error?: string; isEmpty?: boolean } => {
      const current = marketRef.current;
      const expectedSym = (options?.expectedSymbol ?? symbolRef.current)
        .trim()
        .toUpperCase();

      const parsed = parseIncomingFeedPayload(
        rawJson,
        current.chain,
        current.spot,
        selectedExpiryRef.current.daysToExpiry,
        Boolean(options?.isRestSnapshot)
      );

      if (!parsed) {
        return { ok: false, error: 'Backend returned an unrecognizable payload.' };
      }

      // Discard stale frames belonging to another symbol
      if (parsed.symbol && parsed.symbol !== expectedSym) {
        return { ok: false };
      }

      if (parsed.error) {
        return { ok: false, error: parsed.error };
      }

      if (parsed.expiries && parsed.expiries.length > 0) {
        expiriesRef.current = parsed.expiries;
        setExpiries(parsed.expiries);
        const currentExpId = selectedExpiryRef.current.id;
        const targetExp =
          (parsed.expiry &&
            parsed.expiries.find((e) => e.id === parsed.expiry)) ||
          parsed.expiries.find((e) => e.id === currentExpId) ||
          parsed.expiries[0];
        if (targetExp.id !== currentExpId) {
          selectedExpiryRef.current = targetExp;
          setSelectedExpiryId(targetExp.id);
        }
      } else if (parsed.expiry) {
        const match = expiriesRef.current.find((e) => e.id === parsed.expiry);
        if (match && match.id !== selectedExpiryRef.current.id) {
          selectedExpiryRef.current = match;
          setSelectedExpiryId(match.id);
        }
      }

      if (parsed.isEmptyRows && !parsed.spot) {
        return {
          ok: false,
          isEmpty: true,
          error: `Backend returned empty option chain rows for ${expectedSym}.`,
        };
      }

      if (feedModeRef.current === 'LIVE' && parsed.chain && parsed.chain.length > 0) {
        const drops = detectChainOiDrops({
          symbol: expectedSym,
          expiry: parsed.expiry || selectedExpiryRef.current.id,
          nextChain: parsed.chain,
          config: oiAlertConfigRef.current,
          source: options?.isRestSnapshot ? 'REST_ALERT' : 'LIVE_TICK',
          liveOiMap: liveOiBaselineRef.current,
          seenMap: oiSeenMapRef.current,
        });
        if (drops.length > 0) {
          pushOiAlerts(drops);
        }
      }

      const rawSource =
        rawJson &&
        typeof rawJson === 'object' &&
        typeof (rawJson as Record<string, unknown>).source === 'string'
          ? String((rawJson as Record<string, unknown>).source)
          : undefined;

      const resolvedNextSpot = parsed.spot ?? current.spot;
      const resolvedPrevClose = parsed.prevClose ?? current.prevClose;
      let resolvedNextFut = parsed.futPrice;
      if (resolvedNextFut === undefined) {
        if (parsed.spot !== undefined && current.spot > 0) {
          const rawBasis = current.futPrice - current.spot;
          const maxSensibleBasis = parsed.spot * 0.05;
          const safeBasis =
            Math.abs(rawBasis) <= maxSensibleBasis ? rawBasis : 0;
          resolvedNextFut = Number((parsed.spot + safeBasis).toFixed(2));
        } else {
          resolvedNextFut = current.futPrice;
        }
      }
      const resolvedNextChain = parsed.chain ?? current.chain;
      const resolvedExpiryIso = normalizeExpiryToIso(
        parsed.expiry || selectedExpiryRef.current.id
      );

      syncLiveCachesFromFeed({
        sym: expectedSym,
        expiryIso: resolvedExpiryIso,
        spot: resolvedNextSpot,
        prevClose: resolvedPrevClose,
        futPrice: resolvedNextFut,
        indiaVix: parsed.indiaVix,
        ivp: parsed.ivp,
        pcr: parsed.pcr,
        maxPain: parsed.maxPain,
        chain: resolvedNextChain,
        source: rawSource,
      });

      setMarket((prev) => {
        const nextSpot = parsed.spot ?? prev.spot;
        const nextChain = parsed.chain ?? prev.chain;
        let nextFut = parsed.futPrice;
        if (nextFut === undefined) {
          if (parsed.spot !== undefined && prev.spot > 0) {
            const rawBasis = prev.futPrice - prev.spot;
            const maxSensibleBasis = parsed.spot * 0.05;
            const safeBasis =
              Math.abs(rawBasis) <= maxSensibleBasis ? rawBasis : 0;
            nextFut = Number((parsed.spot + safeBasis).toFixed(2));
          } else {
            nextFut = prev.futPrice;
          }
        }

        return {
          ...prev,
          spot: nextSpot,
          prevClose: parsed.prevClose ?? prev.prevClose,
          futPrice: nextFut,
          indiaVix: parsed.indiaVix ?? prev.indiaVix,
          ivp: parsed.ivp ?? prev.ivp,
          pcrOverride:
            nextChain.length > 0
              ? undefined
              : parsed.pcr ?? prev.pcrOverride,
          maxPainOverride:
            parsed.maxPain ?? (parsed.chain ? undefined : prev.maxPainOverride),
          chain: nextChain,
        };
      });

      if (parsed.isEmptyRows) {
        return {
          ok: false,
          isEmpty: true,
          error: `Backend returned empty option chain rows for ${expectedSym} (${selectedExpiryRef.current.id}).`,
        };
      }

      return { ok: true };
    },
    [pushOiAlerts, syncLiveCachesFromFeed]
  );

  const activeInstrument = useMemo(
    () =>
      fnoInstruments.find((inst) => inst.symbol === symbol) ||
      getBuiltinInstrument(symbol),
    [fnoInstruments, symbol]
  );

  // Mock Simulation runs in MOCK mode OR as final fallback when both WS and REST are unavailable
  const shouldRunFallbackSim =
    isSimRunning &&
    (feedMode === 'MOCK' ||
      (liveStatus !== 'CONNECTED' && liveStatus !== 'REST_POLLING'));

  useEffect(() => {
    if (!shouldRunFallbackSim) return;

    const timer = window.setInterval(() => {
      const prev = marketRef.current;
      const { nextSpot, nextChain } = stepSimulatedChain(
        prev.spot,
        prev.chain,
        selectedExpiry,
        activeInstrument.spot,
        activeInstrument.lotSize
      );
      const basis = prev.futPrice - prev.spot;
      setMarket({
        ...prev,
        spot: nextSpot,
        futPrice: Number((nextSpot + basis).toFixed(2)),
        pcrOverride: undefined,
        maxPainOverride: undefined,
        chain: nextChain,
      });
    }, 1500);

    return () => window.clearInterval(timer);
  }, [shouldRunFallbackSim, selectedExpiry, activeInstrument]);

  // Dedicated /ws/oi-alerts + /api/oi-alerts fallback listener when LIVE & NSE Market Open
  useEffect(() => {
    if (feedMode !== 'LIVE' || !nseMarketStatus.isMarketOpen) {
      if (oiWsRef.current) {
        oiWsRef.current.close();
        oiWsRef.current = null;
      }
      setOiWsConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;

    const pollOiAlertsRest = async () => {
      if (cancelled) return;
      const cfg = feedConfigRef.current;
      if (!normalizeRestBaseUrl(cfg.restUrl)) return;
      const baseUrl = deriveOiAlertsRestUrl(cfg.restUrl);
      const alertCfg = oiAlertConfigRef.current;
      const params = new URLSearchParams({
        min_drop: String(alertCfg.minDrop),
        indices: OI_ALERT_INDEX_LIST.join(','),
      });
      if (alertCfg.maxDrop !== null) {
        params.set('max_drop', String(alertCfg.maxDrop));
      }
      const headers = buildBackendHeaders(cfg.apiToken);
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 2500);
      try {
        const res = await fetch(`${baseUrl}?${params.toString()}`, {
          credentials: 'include',
          headers,
          signal: controller.signal,
        });
        window.clearTimeout(timeout);
        if (!cancelled && res.ok) {
          const json = await res.json();
          const parsed = parseBackendOiAlertPayload(json, 'REST_ALERT');
          if (parsed.length > 0) {
            pushOiAlerts(parsed);
          }
        }
      } catch {
        window.clearTimeout(timeout);
      }
    };

    const connectOiAlertsWs = () => {
      if (cancelled) return;
      if (oiWsRef.current) {
        oiWsRef.current.onopen = null;
        oiWsRef.current.onmessage = null;
        oiWsRef.current.onerror = null;
        oiWsRef.current.onclose = null;
        oiWsRef.current.close();
        oiWsRef.current = null;
      }

      const wsUrl = sanitizeWebSocketUrl(
        deriveOiAlertsWsUrl(
          feedConfigRef.current.wsUrl || feedConfigRef.current.restUrl
        )
      );
      if (!wsUrl) {
        setOiWsConnected(false);
        return;
      }
      try {
        const sock = new WebSocket(wsUrl);
        oiWsRef.current = sock;

        sock.onopen = () => {
          if (cancelled) return;
          setOiWsConnected(true);
          const cfg = oiAlertConfigRef.current;
          const activeSessionId = resolveActiveUpstoxSessionId(
            upstoxSessionIdRef.current
          );
          try {
            sock.send(
              JSON.stringify({
                type: 'SUBSCRIBE_OI_ALERTS',
                min_drop: cfg.minDrop,
                max_drop: cfg.maxDrop,
                indices: OI_ALERT_INDEX_LIST,
                ...(activeSessionId ? { session_id: activeSessionId } : {}),
              })
            );
          } catch {
            // ignore
          }
        };

        sock.onmessage = (ev) => {
          if (cancelled) return;
          try {
            const payload = JSON.parse(ev.data);
            const parsed = parseBackendOiAlertPayload(payload, 'WS_ALERT');
            if (parsed.length > 0) {
              pushOiAlerts(parsed);
            }
          } catch {
            // ignore malformed frame
          }
        };

        sock.onerror = () => {
          if (!cancelled) setOiWsConnected(false);
        };

        sock.onclose = () => {
          if (cancelled) return;
          setOiWsConnected(false);
          if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
          reconnectTimer = window.setTimeout(() => {
            if (!cancelled && feedModeRef.current === 'LIVE') {
              connectOiAlertsWs();
            }
          }, 5000);
        };
      } catch {
        setOiWsConnected(false);
      }
    };

    connectOiAlertsWs();
    void pollOiAlertsRest();
    pollTimer = window.setInterval(() => {
      if (!oiWsRef.current || oiWsRef.current.readyState !== WebSocket.OPEN) {
        void pollOiAlertsRest();
      }
    }, 5000);

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (oiWsRef.current) {
        oiWsRef.current.onopen = null;
        oiWsRef.current.onmessage = null;
        oiWsRef.current.onerror = null;
        oiWsRef.current.onclose = null;
        oiWsRef.current.close();
        oiWsRef.current = null;
      }
      setOiWsConnected(false);
    };
  }, [feedMode, nseMarketStatus.isMarketOpen, feedConfig.wsUrl, feedConfig.restUrl, pushOiAlerts]);

  // Sync threshold changes to open /ws/oi-alerts socket
  useEffect(() => {
    if (oiWsRef.current && oiWsRef.current.readyState === WebSocket.OPEN) {
      try {
        oiWsRef.current.send(
          JSON.stringify({
            type: 'UPDATE_OI_THRESHOLDS',
            min_drop: oiAlertConfig.minDrop,
            max_drop: oiAlertConfig.maxDrop,
            indices: OI_ALERT_INDEX_LIST,
          })
        );
      } catch {
        // ignore
      }
    }
  }, [oiAlertConfig.minDrop, oiAlertConfig.maxDrop]);

  // Fetch F&O instruments list from backend on mount & whenever backend URL/token updates (works in Free Preview too)
  useEffect(() => {
    const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
    if (!cleanBase) {
      setBackendInstrumentsSynced(false);
      return;
    }

    let cancelled = false;
    const headers = buildBackendHeaders(feedConfig.apiToken);

    const loadInstruments = async () => {
      for (const url of [
        `${cleanBase}/api/instruments`,
        `${cleanBase}/instruments`,
        `${cleanBase}/api/symbols`,
        `${cleanBase}/symbols`,
        `${cleanBase}/api/fno-stocks`,
      ]) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 2500);
        try {
          const res = await fetch(url, {
            credentials: 'include',
            headers,
            signal: controller.signal,
          });
          window.clearTimeout(timer);
          if (res.ok) {
            const json = await res.json();
            const parsed = parseBackendInstruments(json);
            if (!cancelled && parsed.length > 0) {
              registerRuntimeInstruments(parsed);
              setFnoInstruments((prev) => mergeFnoInstruments(prev, parsed));
              setBackendInstrumentsSynced(true);
              return;
            }
          }
        } catch {
          window.clearTimeout(timer);
        }
      }
      if (!cancelled) setBackendInstrumentsSynced(false);
    };

    void loadInstruments();
    return () => {
      cancelled = true;
    };
  }, [feedMode, feedConfig.restUrl, feedConfig.apiToken, upstoxToken, upstoxSessionId, liveStatus]);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeSocket = useCallback(() => {
    clearReconnectTimer();
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
  }, [clearReconnectTimer]);

  const wsFailureRef = useRef<string | null>(null);

  const fetchBackendExpiries = useCallback(
    async (
      cfg: FeedConfig,
      sym: string
    ): Promise<{ ok: boolean; expiries: ExpiryOption[]; error?: string }> => {
      const cleanBase = normalizeRestBaseUrl(cfg.restUrl);
      if (!cleanBase) {
        return { ok: false, expiries: [] };
      }
      if (getBackendRateLimitRemainingMs(cleanBase) > 0) {
        return { ok: false, expiries: [] };
      }

      const symUpper = sym.trim().toUpperCase();
      return runWithInFlightDedupe(`app-expiries:${cleanBase}|${symUpper}`, async () => {
        const headers = buildBackendHeaders(cfg.apiToken);
        const query = `symbol=${encodeURIComponent(symUpper)}`;
        const endpoints = [
          `${cleanBase}/api/expiries?${query}`,
          `${cleanBase}/expiries?${query}`,
        ];

        for (const url of endpoints) {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 3000);
          try {
            const res = await fetch(url, {
              credentials: 'include',
              headers,
              signal: controller.signal,
            });
            window.clearTimeout(timeoutId);
            if (res.status === 429) {
              noteBackendRateLimit(
                cleanBase,
                res.headers.get('Retry-After'),
                'HTTP 429: Too many requests'
              );
              return { ok: false, expiries: [], error: 'Rate limited' };
            }
            if (res.ok) {
              const json = await res.json();
              const parsed = parseBackendExpiries(json);
              if (parsed.length > 0) {
                clearBackendRateLimit(cleanBase);
                return { ok: true, expiries: parsed };
              }
            }
          } catch {
            window.clearTimeout(timeoutId);
          }
        }

        return { ok: false, expiries: [] };
      });
    },
    []
  );

  const fetchRestSnapshot = useCallback(
    async (
      cfg: FeedConfig,
      sym: string,
      expiryInput?: string
    ): Promise<{ ok: boolean; url?: string; error?: string; isEmpty?: boolean }> => {
      const cleanBase = normalizeRestBaseUrl(cfg.restUrl);
      if (!cleanBase) {
        return {
          ok: false,
          error:
            'Backend REST API URL is not configured. Set VITE_API_URL or configure it in Feed Settings.',
        };
      }

      if (getBackendRateLimitRemainingMs(cleanBase) > 0) {
        return { ok: false };
      }

      const normalizedExpiry = expiryInput ? normalizeExpiryToIso(expiryInput) : '';
      const symUpper = sym.trim().toUpperCase();
      const dedupeKey = `app-chain:${cleanBase}|${symUpper}|${normalizedExpiry}`;

      return runWithInFlightDedupe(dedupeKey, async () => {
        const headers = buildBackendHeaders(cfg.apiToken);
        const query = normalizedExpiry
          ? `symbol=${encodeURIComponent(symUpper)}&expiry=${encodeURIComponent(
              normalizedExpiry
            )}`
          : `symbol=${encodeURIComponent(symUpper)}`;
        const endpoints = [
          `${cleanBase}/api/option-chain?${query}`,
          `${cleanBase}/option-chain?${query}`,
        ];

        for (const url of endpoints) {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 3500);

          try {
            const res = await fetch(url, {
              credentials: 'include',
              headers,
              signal: controller.signal,
            });
            window.clearTimeout(timeoutId);

            if (res.ok) {
              const json = await res.json();
              const applied = applyParsedFeed(json, {
                expectedSymbol: symUpper,
                isRestSnapshot: true,
              });
              if (!applied.ok) {
                if (applied.error && isRateLimitedErrorMessage(applied.error)) {
                  noteBackendRateLimit(
                    cleanBase,
                    res.headers.get('Retry-After'),
                    applied.error
                  );
                  return { ok: false, url };
                }
                return {
                  ok: false,
                  url,
                  isEmpty: applied.isEmpty,
                  error:
                    applied.error ||
                    `Invalid or mismatched payload returned from ${url}`,
                };
              }
              clearBackendRateLimit(cleanBase);
              return { ok: true, url };
            }

            if (res.status !== 404) {
              let errDetail = '';
              try {
                const errJson = await res.json();
                if (errJson && typeof errJson === 'object') {
                  errDetail =
                    (errJson as Record<string, string>).detail ||
                    (errJson as Record<string, string>).error ||
                    (errJson as Record<string, string>).message ||
                    '';
                }
              } catch {
                // ignore non-json error body
              }

              if (
                isRateLimitStatus(res.status, errDetail) ||
                isRateLimitedErrorMessage(errDetail)
              ) {
                noteBackendRateLimit(
                  cleanBase,
                  res.headers.get('Retry-After'),
                  errDetail || 'HTTP 429: Too many requests'
                );
                return { ok: false, url };
              }

              return {
                ok: false,
                url,
                error: `REST ${res.status} ${res.statusText}${
                  errDetail ? `: ${errDetail}` : ''
                } (${url})`,
              };
            }
          } catch (err) {
            window.clearTimeout(timeoutId);
            const msg =
              err instanceof DOMException && err.name === 'AbortError'
                ? `REST request timed out at ${url}`
                : err instanceof Error
                ? `REST ${err.name}: ${err.message} at ${url}`
                : `REST connection failed at ${url}`;
            return { ok: false, url, error: msg };
          }
        }

        return {
          ok: false,
          error: `No option-chain REST endpoint (404) at ${cleanBase}`,
        };
      });
    },
    [applyParsedFeed]
  );

  // Background helper: fetch an option chain snapshot for another symbol/expiry into live caches
  const fetchExternalOptionChainSnapshot = useCallback(
    async (cfg: FeedConfig, targetSym: string, expiryInput?: string) => {
      const symUpper = targetSym.trim().toUpperCase();
      if (!symUpper || symUpper === 'INDIAVIX') return;
      const cleanBase = normalizeRestBaseUrl(cfg.restUrl);
      if (!cleanBase) return;
      if (getBackendRateLimitRemainingMs(cleanBase) > 0) return;

      const normExp = expiryInput ? normalizeExpiryToIso(expiryInput) : '';
      const dedupeKey = `app-ext-chain:${cleanBase}|${symUpper}|${normExp}`;

      await runWithInFlightDedupe(dedupeKey, async () => {
        if (getBackendRateLimitRemainingMs(cleanBase) > 0) return;
        const headers = buildBackendHeaders(cfg.apiToken);
        const query = normExp
          ? `symbol=${encodeURIComponent(symUpper)}&expiry=${encodeURIComponent(normExp)}`
          : `symbol=${encodeURIComponent(symUpper)}`;

        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 3500);
        try {
          const res = await fetch(`${cleanBase}/api/option-chain?${query}`, {
            credentials: 'include',
            headers,
            signal: controller.signal,
          });
          window.clearTimeout(timeoutId);
          if (res.status === 429) {
            noteBackendRateLimit(
              cleanBase,
              res.headers.get('Retry-After'),
              'HTTP 429: Too many requests'
            );
            return;
          }
          if (!res.ok) return;
          const json = await res.json();
          const inst =
            fnoInstrumentsRef.current.find((i) => i.symbol === symUpper) ||
            getBuiltinInstrument(symUpper);
          const parsed = parseIncomingFeedPayload(
            json,
            [],
            inst?.spot ?? 1500,
            7,
            true
          );
          if (!parsed) return;
          if (parsed.error && isRateLimitedErrorMessage(parsed.error)) {
            noteBackendRateLimit(cleanBase, null, parsed.error);
            return;
          }

          clearBackendRateLimit(cleanBase);

          const rawSource =
            json &&
            typeof json === 'object' &&
            typeof (json as Record<string, unknown>).source === 'string'
              ? String((json as Record<string, unknown>).source)
              : undefined;
          const resolvedSpot = parsed.spot ?? inst?.spot ?? 1500;
          const resolvedPrev = parsed.prevClose ?? inst?.prevClose ?? resolvedSpot;
          const resolvedFut =
            parsed.futPrice ?? inst?.futPrice ?? Number((resolvedSpot * 1.002).toFixed(2));
          const resolvedExp = normalizeExpiryToIso(parsed.expiry || normExp);

          syncLiveCachesFromFeed({
            sym: symUpper,
            expiryIso: resolvedExp || normExp,
            spot: resolvedSpot,
            prevClose: resolvedPrev,
            futPrice: resolvedFut,
            indiaVix: parsed.indiaVix,
            ivp: parsed.ivp,
            pcr: parsed.pcr,
            maxPain: parsed.maxPain,
            chain: parsed.chain ?? [],
            source: rawSource,
          });
        } catch {
          window.clearTimeout(timeoutId);
        }
      });
    },
    [syncLiveCachesFromFeed]
  );

  // Background helper: fetch lightweight 1D candles for any F&O symbol or INDIAVIX (cached + deduped + 429 guarded)
  const fetchLiveCandleQuote = useCallback(
    async (cfg: FeedConfig, targetSym: string) => {
      const symUpper = targetSym.trim().toUpperCase();
      if (!symUpper) return;
      const cleanBase = normalizeRestBaseUrl(cfg.restUrl);
      if (!cleanBase) return;
      if (getBackendRateLimitRemainingMs(cleanBase) > 0) return;

      const existingQuote = liveQuotesRef.current[symUpper];
      const inst =
        symUpper === 'INDIAVIX'
          ? undefined
          : fnoInstrumentsRef.current.find((i) => i.symbol === symUpper) ||
            getBuiltinInstrument(symUpper);

      const res = await fetchCandlesWithCache({
        restUrl: cfg.restUrl,
        apiToken: cfg.apiToken,
        symbol: symUpper,
        timeframe: '1D',
        instrumentMode: 'SPOT',
        fallbackPrice: existingQuote?.spot ?? inst?.spot,
      });

      if (res.rateLimited || res.source === 'FALLBACK' || res.bars.length === 0) {
        return;
      }

      const bars = res.bars;
      const lastBar = bars[bars.length - 1];
      const prevBar = bars.length > 1 ? bars[bars.length - 2] : undefined;
      const spotVal = lastBar?.close ?? 0;
      if (!(spotVal > 0)) return;

      const prevCloseVal =
        prevBar?.close ??
        lastBar?.open ??
        inst?.prevClose ??
        existingQuote?.prevClose ??
        spotVal;
      const futVal =
        existingQuote?.futPrice ??
        (inst?.futPrice && inst.spot > 0
          ? Number((spotVal + (inst.futPrice - inst.spot)).toFixed(2))
          : Number((spotVal * 1.002).toFixed(2)));

      syncLiveCachesFromFeed({
        sym: symUpper,
        spot: Number(spotVal.toFixed(2)),
        prevClose: Number(prevCloseVal.toFixed(2)),
        futPrice: futVal,
        pcr: existingQuote?.pcr,
        maxPain: existingQuote?.maxPain,
        chain: [],
        source: res.feedOrigin,
      });
    },
    [syncLiveCachesFromFeed]
  );

  const syncSymbolsBatch = useCallback(
    async (targetSymbols: string[], force = false) => {
      if (feedModeRef.current !== 'LIVE') return;
      const cfg = feedConfigRef.current;
      const cleanBase = normalizeRestBaseUrl(cfg.restUrl);
      if (!cleanBase) return;
      if (getBackendRateLimitRemainingMs(cleanBase) > 0) return;

      const now = Date.now();
      const activeUpper = symbolRef.current.trim().toUpperCase();
      const freshnessMs = force ? 20_000 : 45_000;

      const unique = Array.from(
        new Set(targetSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
      ).filter((symUpper) => {
        if (symUpper === activeUpper) return false;
        const existing = liveQuotesRef.current[symUpper];
        return !existing || now - existing.updatedAt > freshnessMs;
      });

      if (unique.length === 0) return;

      return runWithInFlightDedupe(
        `sync-batch:${unique.join(',')}`,
        async () => {
          const batchSize = 2;
          for (let i = 0; i < unique.length; i += batchSize) {
            if (feedModeRef.current !== 'LIVE') break;
            if (getBackendRateLimitRemainingMs(cleanBase) > 0) break;

            const chunk = unique.slice(i, i + batchSize);
            await Promise.all(
              chunk.map((symUpper) => {
                if (
                  ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX'].includes(
                    symUpper
                  )
                ) {
                  return fetchExternalOptionChainSnapshot(cfg, symUpper);
                }
                return fetchLiveCandleQuote(cfg, symUpper);
              })
            );

            if (
              i + batchSize < unique.length &&
              getBackendRateLimitRemainingMs(cleanBase) === 0
            ) {
              await new Promise((resolve) => window.setTimeout(resolve, 350));
            }
          }
        }
      );
    },
    [fetchExternalOptionChainSnapshot, fetchLiveCandleQuote]
  );

  const refreshWatchlistLive = useCallback(
    (force = true) => {
      if (feedModeRef.current !== 'LIVE') return;
      const cfg = feedConfigRef.current;
      if (getBackendRateLimitRemainingMs(cfg.restUrl) > 0) return;
      void fetchLiveCandleQuote(cfg, 'INDIAVIX');

      let extraCodes: string[] = [];
      try {
        const saved = window.localStorage.getItem('option_chalisa_watchlist_symbols_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            extraCodes = parsed.map((s) => String(s || '').trim().toUpperCase());
          }
        }
      } catch {
        // ignore storage read error
      }

      const targets = Array.from(
        new Set([
          'NIFTY',
          'BANKNIFTY',
          'FINNIFTY',
          'MIDCPNIFTY',
          ...extraCodes.filter((c) => c && c !== 'INDIAVIX'),
        ])
      );
      void syncSymbolsBatch(targets, force);
    },
    [fetchLiveCandleQuote, syncSymbolsBatch]
  );

  const refreshOffActiveContracts = useCallback(() => {
    if (feedModeRef.current !== 'LIVE') return;
    const cfg = feedConfigRef.current;
    if (getBackendRateLimitRemainingMs(cfg.restUrl) > 0) return;
    const activeSym = symbolRef.current.trim().toUpperCase();
    const activeExpIso = normalizeExpiryToIso(
      selectedExpiryRef.current.id || selectedExpiryRef.current.shortLabel
    );

    const pairs = new Map<string, { sym: string; exp: string }>();
    const addPair = (rawSym?: string, rawExp?: string) => {
      const symUpper = (rawSym || '').trim().toUpperCase();
      if (!symUpper) return;
      const expIso = rawExp ? normalizeExpiryToIso(rawExp) : '';
      if (symUpper === activeSym && (!expIso || expIso === activeExpIso)) {
        return;
      }
      const key = `${symUpper}::${expIso || 'LATEST'}`;
      if (!pairs.has(key)) {
        pairs.set(key, { sym: symUpper, exp: expIso });
      }
    };

    for (const leg of legsRef.current) {
      if (leg.enabled) addPair(leg.symbol, leg.expiry);
    }
    for (const ord of ordersRef.current) {
      addPair(ord.symbol, ord.expiry);
    }
    for (const draft of draftPortfoliosRef.current) {
      for (const leg of draft.legs) {
        if (leg.enabled) addPair(leg.symbol, leg.expiry);
      }
    }

    const targets = Array.from(pairs.values()).slice(0, 6);
    if (targets.length === 0) return;
    void Promise.all(
      targets.map((t) =>
        fetchExternalOptionChainSnapshot(cfg, t.sym, t.exp || undefined)
      )
    );
  }, [fetchExternalOptionChainSnapshot]);

  // 1. Live INDIAVIX & Watchlist polling
  useEffect(() => {
    if (feedMode !== 'LIVE') return;
    void fetchLiveCandleQuote(feedConfigRef.current, 'INDIAVIX');

    if (activeTab === 'WATCHLIST') {
      refreshWatchlistLive(false);
      const timer = window.setInterval(() => {
        if (feedModeRef.current === 'LIVE' && activeTabRef.current === 'WATCHLIST') {
          refreshWatchlistLive(false);
        }
      }, 12_000);
      return () => window.clearInterval(timer);
    }

    const vixTimer = window.setInterval(() => {
      if (feedModeRef.current === 'LIVE') {
        void fetchLiveCandleQuote(feedConfigRef.current, 'INDIAVIX');
      }
    }, 30_000);
    return () => window.clearInterval(vixTimer);
  }, [feedMode, activeTab, fetchLiveCandleQuote, refreshWatchlistLive]);

  // 2. Live contract polling for off-active Positions, Orders, Draft Portfolios, Verified P&L
  useEffect(() => {
    const needsContractSync =
      activeTab === 'POSITIONS' ||
      activeTab === 'ORDERS' ||
      (activeTab === 'TRADE' &&
        (tradeSubTool === 'DRAFT_PORTFOLIOS' || tradeSubTool === 'VERIFIED_PNL'));

    if (feedMode !== 'LIVE' || !needsContractSync) return;

    refreshOffActiveContracts();
    const timer = window.setInterval(() => {
      if (feedModeRef.current === 'LIVE') {
        refreshOffActiveContracts();
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [
    feedMode,
    activeTab,
    tradeSubTool,
    legs.length,
    orders.length,
    draftPortfolios.length,
    symbol,
    selectedExpiryId,
    refreshOffActiveContracts,
  ]);

  // 3. Live F&O Explorer / Heatmap / Breadth quote polling (throttled & cached)
  useEffect(() => {
    const needsUniverseSync =
      activeTab === 'HOME' ||
      (activeTab === 'ANALYSE' &&
        (analyseSubTool === 'STOCK_DATA' ||
          analyseSubTool === 'HEATMAP' ||
          analyseSubTool === 'MARKET_ANALYSIS' ||
          analyseSubTool === 'SCREENER'));

    if (feedMode !== 'LIVE' || !needsUniverseSync) return;

    const priorityList = fnoInstrumentsRef.current
      .slice(0, 24)
      .map((i) => i.symbol);
    void syncSymbolsBatch(priorityList, false);

    const timer = window.setInterval(() => {
      if (feedModeRef.current === 'LIVE') {
        void syncSymbolsBatch(
          fnoInstrumentsRef.current.slice(0, 24).map((i) => i.symbol),
          false
        );
      }
    }, 45_000);

    return () => window.clearInterval(timer);
  }, [feedMode, activeTab, analyseSubTool, syncSymbolsBatch]);

  const sendWsSubscribe = useCallback((sym: string, expiryIso: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        const normalizedExp = normalizeExpiryToIso(expiryIso);
        const activeSessionId = resolveActiveUpstoxSessionId(
          upstoxSessionIdRef.current
        );
        const frame: Record<string, unknown> = {
          type: 'SUBSCRIBE',
          symbol: sym,
          expiry: normalizedExp || expiryIso,
        };
        if (activeSessionId) {
          frame.session_id = activeSessionId;
        }
        wsRef.current.send(JSON.stringify(frame));
      } catch {
        // ignore send errors on closing socket
      }
    }
  }, []);

  const syncSymbolFromBackend = useCallback(
    async (sym: string, cfg: FeedConfig, seq: number) => {
      // 1. Fetch valid expiries for the selected symbol first
      const expRes = await fetchBackendExpiries(cfg, sym);
      if (syncSeqRef.current !== seq || symbolRef.current !== sym) return;

      let targetExpiryId = selectedExpiryRef.current.id;

      if (expRes.ok && expRes.expiries.length > 0) {
        expiriesRef.current = expRes.expiries;
        selectedExpiryRef.current = expRes.expiries[0];
        setExpiries(expRes.expiries);
        targetExpiryId = expRes.expiries[0].id;
        setSelectedExpiryId(targetExpiryId);
      } else {
        // Fallback: call /api/option-chain?symbol=... without stale expiry so backend returns nearest expiry
        const noExpSnapshot = await fetchRestSnapshot(cfg, sym);
        if (syncSeqRef.current !== seq || symbolRef.current !== sym) return;
        if (noExpSnapshot.ok) {
          setLiveStatus((prev) =>
            prev === 'CONNECTED' ? 'CONNECTED' : 'REST_POLLING'
          );
          setLiveError(null);
          sendWsSubscribe(sym, selectedExpiryRef.current.id);
          return;
        }
      }

      // 2. Fetch option chain for (symbol, nearest valid expiry)
      const chainRes = await fetchRestSnapshot(cfg, sym, targetExpiryId);
      if (syncSeqRef.current !== seq || symbolRef.current !== sym) return;

      if (chainRes.ok) {
        setLiveStatus((prev) =>
          prev === 'CONNECTED' ? 'CONNECTED' : 'REST_POLLING'
        );
        setLiveError(null);
      } else if (chainRes.error) {
        setLiveError(chainRes.error);
      }

      // 3. Update WebSocket subscription to exact symbol & expiry
      sendWsSubscribe(sym, targetExpiryId);
    },
    [fetchBackendExpiries, fetchRestSnapshot, sendWsSubscribe]
  );

  // REST Polling whenever LIVE mode is active and WebSocket is not CONNECTED
  useEffect(() => {
    if (feedMode !== 'LIVE' || liveStatus === 'CONNECTED') return;

    let cancelled = false;
    const pollOnce = async () => {
      const activeSym = symbolRef.current;
      const activeExp = normalizeExpiryToIso(
        selectedExpiryRef.current.id || selectedExpiryRef.current.shortLabel
      );
      const result = await fetchRestSnapshot(
        feedConfigRef.current,
        activeSym,
        activeExp
      );
      if (
        cancelled ||
        feedModeRef.current !== 'LIVE' ||
        symbolRef.current !== activeSym
      ) {
        return;
      }

      if (result.ok) {
        setLiveStatus((prev) => (prev === 'CONNECTED' ? 'CONNECTED' : 'REST_POLLING'));
        setLiveError(null);
      } else {
        setLiveStatus((prev) => (prev === 'CONNECTED' ? 'CONNECTED' : 'RECONNECTING'));
        const parts = [wsFailureRef.current, result.error].filter(Boolean);
        setLiveError(
          parts.length > 0
            ? `${parts.join(' · ')}`
            : 'Unable to sync option chain from local backend.'
        );
      }
    };

    void pollOnce();
    const pollTimer = window.setInterval(() => {
      void pollOnce();
    }, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
    };
  }, [feedMode, liveStatus, fetchRestSnapshot]);

  const connectWebSocket = useCallback(
    (cfg: FeedConfig, isRetry = false) => {
      closeSocket();

      if (!cfg.wsUrl.trim()) {
        const hasRest = Boolean(normalizeRestBaseUrl(cfg.restUrl));
        wsFailureRef.current = hasRest
          ? 'WebSocket URL is empty.'
          : 'Backend URL is not configured.';
        setLiveStatus('RECONNECTING');
        setLiveError(
          hasRest
            ? 'WebSocket URL is empty. Attempting REST polling fallback...'
            : 'Backend URL is not configured. Set VITE_API_URL or enter your backend URL in Feed Settings.'
        );
        return;
      }

      if (!isRetry) {
        reconnectAttemptRef.current = 0;
        wsFailureRef.current = null;
      }

      try {
        setLiveStatus((prev) =>
          isRetry ? (prev === 'REST_POLLING' ? 'REST_POLLING' : 'RECONNECTING') : 'CONNECTING'
        );
        if (!isRetry) setLiveError(null);

        const safeWsUrl = sanitizeWebSocketUrl(cfg.wsUrl);
        const socket = new WebSocket(safeWsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          reconnectAttemptRef.current = 0;
          wsFailureRef.current = null;
          setLiveStatus('CONNECTED');
          setLiveError(null);
          const activeToken = cfg.apiToken.trim() || getStoredUpstoxToken();
          const activeSessionId = resolveActiveUpstoxSessionId(
            upstoxSessionIdRef.current
          );
          const authPayload: Record<string, unknown> = {
            type: 'AUTH_SUBSCRIBE',
            symbol: symbolRef.current,
            expiry: normalizeExpiryToIso(
              selectedExpiryRef.current.id || selectedExpiryRef.current.shortLabel
            ),
          };
          if (activeSessionId) {
            authPayload.session_id = activeSessionId;
          }
          if (activeToken) {
            authPayload.token = activeToken;
          }
          if (cfg.clientId.trim()) {
            authPayload.clientId = cfg.clientId.trim();
          }
          socket.send(JSON.stringify(authPayload));
        };

        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            const applied = applyParsedFeed(payload, {
              expectedSymbol: symbolRef.current,
              isRestSnapshot: false,
            });
            if (!applied.ok && applied.error) {
              setLiveError(applied.error);
            } else if (applied.ok) {
              setLiveError(null);
            }
          } catch (err) {
            setLiveError(
              err instanceof Error
                ? `Invalid WebSocket JSON frame: ${err.message}`
                : 'Invalid JSON frame received from WebSocket.'
            );
          }
        };

        const scheduleReconnect = (reason: string) => {
          if (feedModeRef.current !== 'LIVE') return;
          wsFailureRef.current = reason;
          setLiveStatus((prev) =>
            prev === 'REST_POLLING' ? 'REST_POLLING' : 'RECONNECTING'
          );
          setLiveError(reason);

          clearReconnectTimer();
          const attempt = reconnectAttemptRef.current;
          const delayMs = Math.min(2500 * Math.pow(1.5, attempt), 10000);
          reconnectAttemptRef.current = attempt + 1;

          reconnectTimerRef.current = window.setTimeout(() => {
            if (feedModeRef.current === 'LIVE') {
              connectWebSocket(feedConfigRef.current, true);
            }
          }, delayMs);
        };

        socket.onerror = () => {
          scheduleReconnect(`WS failed at ${cfg.wsUrl}.`);
        };

        socket.onclose = (ev) => {
          if (feedModeRef.current === 'LIVE') {
            scheduleReconnect(
              `WS closed (code ${ev.code}${ev.reason ? `: ${ev.reason}` : ''}) at ${cfg.wsUrl}.`
            );
          }
        };
      } catch (err) {
        const msg =
          err instanceof Error
            ? `WS ${err.name}: ${err.message}`
            : `Failed to open WebSocket at ${cfg.wsUrl}.`;
        wsFailureRef.current = msg;
        setLiveStatus('RECONNECTING');
        setLiveError(msg);
      }
    },
    [applyParsedFeed, clearReconnectTimer, closeSocket]
  );

  useEffect(() => {
    return () => closeSocket();
  }, [closeSocket]);

  // Auto-discover backend live option chain on mount and whenever Upstox session/token updates
  useEffect(() => {
    if (isExchangingSession) return;
    let cancelled = false;
    const probeLocalBackend = async () => {
      const cfg = feedConfigRef.current;
      const cleanBase = normalizeRestBaseUrl(cfg.restUrl);
      if (!cleanBase) return;
      const headers = buildBackendHeaders(cfg.apiToken);

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 2200);
      try {
        const res = await fetch(
          `${cleanBase}/api/expiries?symbol=${encodeURIComponent(symbolRef.current)}`,
          { credentials: 'include', headers, signal: controller.signal }
        );
        window.clearTimeout(timer);
        if (!cancelled && res.ok && !userForcedMockRef.current) {
          await res.json();
          if (!cancelled && !userForcedMockRef.current) {
            const seq = ++syncSeqRef.current;
            setFeedMode('LIVE');
            connectWebSocket(cfg, false);
            void syncSymbolFromBackend(symbolRef.current, cfg, seq);
          }
          return;
        }
        if (res.status === 401) {
          // Backend reachable in Free Preview mode (no Upstox token/session yet)
          return;
        }
      } catch {
        window.clearTimeout(timer);
      }

      // Secondary probe on /api/option-chain if /api/expiries wasn't exposed
      const controller2 = new AbortController();
      const timer2 = window.setTimeout(() => controller2.abort(), 2200);
      try {
        const res2 = await fetch(
          `${cleanBase}/api/option-chain?symbol=${encodeURIComponent(symbolRef.current)}`,
          { credentials: 'include', headers, signal: controller2.signal }
        );
        window.clearTimeout(timer2);
        if (!cancelled && res2.ok && !userForcedMockRef.current) {
          await res2.json();
          if (!cancelled && !userForcedMockRef.current) {
            const seq = ++syncSeqRef.current;
            setFeedMode('LIVE');
            connectWebSocket(cfg, false);
            void syncSymbolFromBackend(symbolRef.current, cfg, seq);
          }
        }
      } catch {
        window.clearTimeout(timer2);
      }
    };

    void probeLocalBackend();
    return () => {
      cancelled = true;
    };
  }, [
    isExchangingSession,
    connectWebSocket,
    syncSymbolFromBackend,
    upstoxToken,
    upstoxSessionId,
  ]);

  const handleConnectUpstox = useCallback(async () => {
    setIsConnectingUpstox(true);
    setUpstoxAuthError(null);
    setStoredUpstoxLoggedOut(false);
    setStoredUserForcedMock(false);
    setStoredFeedConfig(feedConfigRef.current);
    const result = await requestUpstoxLoginUrl(feedConfigRef.current.restUrl);
    if (result.ok && result.authUrl) {
      window.location.assign(result.authUrl);
      return;
    }
    setIsConnectingUpstox(false);
    setUpstoxAuthError(
      result.error || 'Failed to initiate Upstox OAuth login.'
    );
  }, []);

  const handleDisconnectUpstox = useCallback(() => {
    const currentToken = upstoxToken || feedConfigRef.current.apiToken;
    const currentSession =
      upstoxSessionIdRef.current || getStoredUpstoxSessionId();
    void logoutBackendSession(
      feedConfigRef.current.restUrl,
      currentToken,
      currentSession
    );
    clearStoredUpstoxToken();
    clearStoredUpstoxSessionId();
    clearStoredUserProfile();
    setStoredUpstoxLoggedOut(true);
    upstoxSessionIdRef.current = '';
    setUpstoxToken('');
    setUpstoxSessionId('');
    setBackendSessionActive(false);
    setUserProfile(null);
    setUpstoxAuthError(null);
    setFeedConfig((prev) => {
      const next = { ...prev, apiToken: '', clientId: '' };
      feedConfigRef.current = next;
      setStoredFeedConfig(next);
      return next;
    });
    liveOiBaselineRef.current.clear();
    userForcedMockRef.current = true;
    closeSocket();
    if (oiWsRef.current) {
      oiWsRef.current.onopen = null;
      oiWsRef.current.onmessage = null;
      oiWsRef.current.onerror = null;
      oiWsRef.current.onclose = null;
      oiWsRef.current.close();
      oiWsRef.current = null;
    }
    setOiWsConnected(false);
    setFeedMode('MOCK');
    setLiveStatus('MOCK');
    setLiveError(null);
  }, [closeSocket, upstoxToken]);

  const handleAuthSuccess = useCallback((account: RegisteredAccountPublic) => {
    setAuthAccount(account);
    setRegisteredAccounts(loadRegisteredAccounts());
    if (account.upstoxClientId && !feedConfigRef.current.clientId.trim()) {
      setFeedConfig((prev) => {
        if (prev.clientId.trim()) return prev;
        const next = { ...prev, clientId: account.upstoxClientId || '' };
        feedConfigRef.current = next;
        setStoredFeedConfig(next);
        return next;
      });
    }
  }, []);

  const handleLogoutAll = useCallback(() => {
    logoutLocalAccount();
    setAuthAccount(null);
    const hasUpstox = Boolean(
      upstoxToken.trim() ||
        upstoxSessionIdRef.current.trim() ||
        feedConfigRef.current.apiToken.trim() ||
        backendSessionActive
    );
    if (hasUpstox) {
      handleDisconnectUpstox();
    }
  }, [backendSessionActive, handleDisconnectUpstox, upstoxToken]);

  const handleToggleAccountStatus = useCallback((accountId: string) => {
    const nextList = toggleRegisteredAccountStatus(accountId);
    setRegisteredAccounts(nextList);
    setAuthAccount((prev) => {
      if (!prev || prev.id !== accountId) return prev;
      const updated = nextList.find((a) => a.id === accountId);
      return updated && updated.status === 'ACTIVE' ? updated : null;
    });
  }, []);

  const handleDeleteAccountRecord = useCallback((accountId: string) => {
    const nextList = deleteRegisteredAccount(accountId);
    setRegisteredAccounts(nextList);
    setAuthAccount((prev) => (prev?.id === accountId ? null : prev));
  }, []);

  const handleChangeFeedMode = (mode: FeedMode) => {
    liveOiBaselineRef.current.clear();
    if (mode === 'MOCK') {
      userForcedMockRef.current = true;
      setStoredUserForcedMock(true);
      closeSocket();
      setFeedMode('MOCK');
      setLiveStatus('MOCK');
      setLiveError(null);
    } else {
      userForcedMockRef.current = false;
      setStoredUserForcedMock(false);
      setFeedMode('LIVE');
      connectWebSocket(feedConfig, false);
      const seq = ++syncSeqRef.current;
      void syncSymbolFromBackend(symbolRef.current, feedConfig, seq);
    }
  };

  const handleChangeSymbol = (nextSymbol: string) => {
    liveOiBaselineRef.current.clear();
    const normalizedSym = nextSymbol.trim().toUpperCase();
    const seq = ++syncSeqRef.current;
    const base =
      fnoInstruments.find((inst) => inst.symbol === normalizedSym) ||
      getBuiltinInstrument(normalizedSym);

    // Reset expiries to valid future dates for this symbol immediately (never keep stale expiry)
    const symbolDefaultExpiries = buildDefaultExpiries(normalizedSym);
    const nearestExpiry = symbolDefaultExpiries[0];

    symbolRef.current = normalizedSym;
    expiriesRef.current = symbolDefaultExpiries;
    selectedExpiryRef.current = nearestExpiry;
    setSymbol(normalizedSym);
    setExpiries(symbolDefaultExpiries);
    setSelectedExpiryId(nearestExpiry.id);

    const nextChain = generateInitialOptionChain(
      base.spot,
      nearestExpiry,
      base.strikeStep,
      base.lotSize
    );
    setMarket({
      spot: base.spot,
      prevClose: base.prevClose,
      futPrice: base.futPrice,
      indiaVix: base.vix,
      ivp: base.ivp,
      pcrOverride: undefined,
      maxPainOverride: undefined,
      chain: nextChain,
    });
    setStrikeSearch('');
    setLegs([]);
    setSelectedLegId(null);
    setHighlightedStrike(null);
    setIsBasketOpen(false);
    setLiveError(null);

    if (feedMode === 'LIVE') {
      void syncSymbolFromBackend(normalizedSym, feedConfig, seq);
    }
  };

  const handleSelectExpiry = (nextExpiryId: string) => {
    const nextExp = expiries.find((e) => e.id === nextExpiryId);
    if (!nextExp) return;
    liveOiBaselineRef.current.clear();
    const seq = ++syncSeqRef.current;
    selectedExpiryRef.current = nextExp;
    setSelectedExpiryId(nextExpiryId);
    setHighlightedStrike(null);

    const normalizedExp = normalizeExpiryToIso(
      nextExp.id || nextExp.shortLabel
    );

    if (feedMode === 'LIVE') {
      setMarket((prev) => ({
        ...prev,
        pcrOverride: undefined,
        maxPainOverride: undefined,
      }));
      setLiveError(null);
      sendWsSubscribe(symbol, normalizedExp);
      void (async () => {
        const res = await fetchRestSnapshot(feedConfig, symbol, normalizedExp);
        if (syncSeqRef.current !== seq || symbolRef.current !== symbol) return;
        if (!res.ok && res.error) {
          setLiveError(res.error);
        } else if (res.ok) {
          setLiveError(null);
        }
      })();
      return;
    }

    const nextChain = generateInitialOptionChain(
      spot,
      nextExp,
      activeInstrument.strikeStep,
      activeInstrument.lotSize
    );
    setMarket((prev) => ({
      ...prev,
      pcrOverride: undefined,
      maxPainOverride: undefined,
      chain: nextChain,
    }));

    setLegs((prevLegs) =>
      prevLegs.map((leg) => {
        const match = nextChain.find((r) => r.strike === leg.strike);
        if (!match) return leg;
        return {
          ...leg,
          entryPrice: leg.type === 'CE' ? match.call.ltp : match.put.ltp,
        };
      })
    );
  };

  const handleAddLeg = (
    side: TradeSide,
    type: OptionType,
    strike: number,
    ltp: number
  ) => {
    const targetExpiry = selectedExpiry.id;
    const hasSameSide = legs.some(
      (l) =>
        l.symbol === symbol &&
        l.expiry === targetExpiry &&
        l.strike === strike &&
        l.type === type &&
        l.side === side &&
        l.enabled
    );

    const remainingAfterToggleOff = hasSameSide
      ? legs.filter(
          (l) =>
            !(
              l.symbol === symbol &&
              l.expiry === targetExpiry &&
              l.strike === strike &&
              l.type === type &&
              l.side === side &&
              l.enabled
            )
        ).length
      : legs.length;

    setLegs((prev) => {
      const sameSideIdx = prev.findIndex(
        (l) =>
          l.symbol === symbol &&
          l.expiry === targetExpiry &&
          l.strike === strike &&
          l.type === type &&
          l.side === side &&
          l.enabled
      );

      // Same side already active -> toggle off (remove matching leg)
      if (sameSideIdx >= 0) {
        return prev.filter(
          (l) =>
            !(
              l.symbol === symbol &&
              l.expiry === targetExpiry &&
              l.strike === strike &&
              l.type === type &&
              l.side === side &&
              l.enabled
            )
        );
      }

      // Opposite side active -> switch side cleanly instead of stacking duplicates
      const oppositeIdx = prev.findIndex(
        (l) =>
          l.symbol === symbol &&
          l.expiry === targetExpiry &&
          l.strike === strike &&
          l.type === type &&
          l.side !== side &&
          l.enabled
      );
      if (oppositeIdx >= 0) {
        let switchedFirst = false;
        const nextLegs: StrategyLeg[] = [];
        for (const leg of prev) {
          const isOppMatch =
            leg.symbol === symbol &&
            leg.expiry === targetExpiry &&
            leg.strike === strike &&
            leg.type === type &&
            leg.side !== side &&
            leg.enabled;
          if (isOppMatch) {
            if (!switchedFirst) {
              switchedFirst = true;
              nextLegs.push({
                ...leg,
                side,
                entryPrice: ltp > 0 ? ltp : leg.entryPrice,
              });
            }
            continue;
          }
          nextLegs.push(leg);
        }
        return nextLegs;
      }

      // Not active yet -> add 1-lot leg
      return [
        ...prev,
        {
          id: `leg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          symbol,
          side,
          type,
          strike,
          expiry: targetExpiry,
          lots: 1,
          entryPrice: ltp,
          enabled: true,
        },
      ];
    });

    if (activeTab === 'OPTION_CHAIN') {
      if (hasSameSide) {
        if (remainingAfterToggleOff === 0) {
          setIsBasketOpen(false);
        }
      } else {
        setIsBasketOpen(true);
      }
    }
  };

  const handleEditStrategyInOptionChain = (explicitLeg?: StrategyLeg) => {
    const selectedFromBuilder = selectedLegId
      ? legs.find((l) => l.id === selectedLegId)
      : undefined;
    const focusLeg =
      explicitLeg ||
      selectedFromBuilder ||
      legs.find((l) => l.enabled) ||
      legs[0];

    setStrikeSearch('');
    setIsBasketOpen(false);
    setActiveTab('OPTION_CHAIN');

    if (!focusLeg) {
      setHighlightedStrike(null);
      return;
    }

    const targetSym = focusLeg.symbol.trim().toUpperCase();
    const targetExpRaw = focusLeg.expiry;
    const targetExpIso = normalizeExpiryToIso(targetExpRaw);

    const findMatchingExpiry = (list: ExpiryOption[]) =>
      list.find(
        (e) =>
          e.id === targetExpRaw ||
          e.shortLabel === targetExpRaw ||
          normalizeExpiryToIso(e.id || e.shortLabel) === targetExpIso
      );

    if (targetSym && targetSym !== symbolRef.current) {
      liveOiBaselineRef.current.clear();
      const seq = ++syncSeqRef.current;
      const base =
        fnoInstruments.find((inst) => inst.symbol === targetSym) ||
        getBuiltinInstrument(targetSym);

      const symbolDefaultExpiries = buildDefaultExpiries(targetSym);
      const chosenExpiry =
        findMatchingExpiry(symbolDefaultExpiries) || symbolDefaultExpiries[0];

      symbolRef.current = targetSym;
      expiriesRef.current = symbolDefaultExpiries;
      selectedExpiryRef.current = chosenExpiry;
      setSymbol(targetSym);
      setExpiries(symbolDefaultExpiries);
      setSelectedExpiryId(chosenExpiry.id);

      const nextChain = generateInitialOptionChain(
        base.spot,
        chosenExpiry,
        base.strikeStep,
        base.lotSize
      );
      setMarket({
        spot: base.spot,
        prevClose: base.prevClose,
        futPrice: base.futPrice,
        indiaVix: base.vix,
        ivp: base.ivp,
        pcrOverride: undefined,
        maxPainOverride: undefined,
        chain: nextChain,
      });
      setLiveError(null);

      if (feedMode === 'LIVE') {
        void (async () => {
          const expRes = await fetchBackendExpiries(feedConfig, targetSym);
          if (syncSeqRef.current !== seq || symbolRef.current !== targetSym) {
            return;
          }

          let resolvedExpiryId = chosenExpiry.id;
          if (expRes.ok && expRes.expiries.length > 0) {
            const matchedBackendExp =
              findMatchingExpiry(expRes.expiries) || expRes.expiries[0];
            expiriesRef.current = expRes.expiries;
            selectedExpiryRef.current = matchedBackendExp;
            setExpiries(expRes.expiries);
            setSelectedExpiryId(matchedBackendExp.id);
            resolvedExpiryId = matchedBackendExp.id;
          }

          const snap = await fetchRestSnapshot(
            feedConfig,
            targetSym,
            normalizeExpiryToIso(resolvedExpiryId)
          );
          if (syncSeqRef.current !== seq || symbolRef.current !== targetSym) {
            return;
          }
          if (snap.ok) {
            setLiveStatus((prev) =>
              prev === 'CONNECTED' ? 'CONNECTED' : 'REST_POLLING'
            );
            setLiveError(null);
          } else if (snap.error) {
            setLiveError(snap.error);
          }
          sendWsSubscribe(targetSym, normalizeExpiryToIso(resolvedExpiryId));
        })();
      }
    } else {
      const matchedExp = findMatchingExpiry(expiriesRef.current);
      if (matchedExp && matchedExp.id !== selectedExpiryRef.current.id) {
        liveOiBaselineRef.current.clear();
        const seq = ++syncSeqRef.current;
        selectedExpiryRef.current = matchedExp;
        setSelectedExpiryId(matchedExp.id);

        const normalizedExp = normalizeExpiryToIso(
          matchedExp.id || matchedExp.shortLabel
        );

        if (feedMode === 'LIVE') {
          setMarket((prev) => ({
            ...prev,
            pcrOverride: undefined,
            maxPainOverride: undefined,
          }));
          setLiveError(null);
          sendWsSubscribe(symbolRef.current, normalizedExp);
          void (async () => {
            const res = await fetchRestSnapshot(
              feedConfig,
              symbolRef.current,
              normalizedExp
            );
            if (
              syncSeqRef.current !== seq ||
              symbolRef.current !== (targetSym || symbolRef.current)
            ) {
              return;
            }
            if (!res.ok && res.error) {
              setLiveError(res.error);
            } else if (res.ok) {
              setLiveError(null);
            }
          })();
        } else {
          const nextChain = generateInitialOptionChain(
            spot,
            matchedExp,
            activeInstrument.strikeStep,
            activeInstrument.lotSize
          );
          setMarket((prev) => ({
            ...prev,
            pcrOverride: undefined,
            maxPainOverride: undefined,
            chain: nextChain,
          }));
        }
      }
    }

    setHighlightedStrike({
      symbol: targetSym || symbolRef.current,
      strike: focusLeg.strike,
      optionType: focusLeg.type,
      reason: 'EDIT',
      nonce: Date.now(),
    });
  };

  const handleChangeTradingMode = useCallback((nextMode: TradingMode) => {
    setTradingMode(nextMode);
    setStoredTradingMode(nextMode);
    if (nextMode === 'virtual') {
      setIsLiveConfirmOpen(false);
      setLiveOrderError(null);
    }
  }, []);

  const handleExecutePaperTrade = useCallback((): number => {
    const active = legs.filter((l) => l.enabled);
    if (active.length === 0) return 0;

    const timestamp = new Date().toLocaleTimeString('en-IN', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const newOrders: OrderRecord[] = active.map((leg, idx) => ({
      id: `ord-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp,
      symbol: leg.symbol,
      expiry: leg.expiry,
      side: leg.side,
      type: leg.type,
      strike: leg.strike,
      lots: leg.lots,
      price: leg.entryPrice,
      status: 'EXECUTED',
      mode: 'virtual',
    }));

    setOrders((prev) => [...newOrders, ...prev]);
    return active.length;
  }, [legs]);

  const handleTradeAllAction = useCallback((): number => {
    const active = legs.filter((l) => l.enabled);
    if (active.length === 0) return 0;

    if (tradingMode === 'virtual') {
      return handleExecutePaperTrade();
    }

    const freshKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `oc-live-${crypto.randomUUID()}`
        : `oc-live-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setLiveOrderIdempotencyKey(freshKey);
    setLiveOrderError(null);
    setIsLiveConfirmOpen(true);
    return 0;
  }, [legs, tradingMode, handleExecutePaperTrade]);

  const handleConfirmLiveOrders = useCallback(
    async ({
      orderType,
      product,
    }: {
      orderType: 'MARKET' | 'LIMIT';
      product: 'I' | 'D';
    }) => {
      const active = legs.filter((l) => l.enabled);
      if (active.length === 0 || isPlacingLiveOrder) return;

      const idemKey =
        liveOrderIdempotencyKey ||
        `oc-live-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setIsPlacingLiveOrder(true);
      setLiveOrderError(null);

      try {
        const resp = await placeLiveBrokerOrders({
          restUrl: feedConfig.restUrl,
          explicitToken: upstoxToken || feedConfig.apiToken,
          explicitSessionId: upstoxSessionId,
          idempotencyKey: idemKey,
          orderType,
          product,
          legs: active.map((leg) => ({
            symbol: leg.symbol,
            expiry: normalizeExpiryToIso(leg.expiry) || leg.expiry,
            side: leg.side,
            type: leg.type,
            strike: leg.strike,
            lots: leg.lots,
            price: leg.entryPrice,
          })),
        });

        if (!resp.ok) {
          setLiveOrderError(
            resp.error || 'Failed to place live broker order. Please retry carefully.'
          );
          return;
        }

        const nowTime = new Date().toLocaleTimeString('en-IN', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const returnedRecords: OrderRecord[] = (resp.results || []).map(
          (item, idx) => ({
            id: `live-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: item.timestamp || nowTime,
            symbol: item.symbol,
            expiry: item.expiry,
            side: item.side,
            type: item.type,
            strike: item.strike,
            lots: item.lots,
            price: item.price,
            status: item.status,
            mode: 'live',
            idempotencyKey: resp.idempotency_key || idemKey,
            brokerOrderId: item.broker_order_id || undefined,
            errorMessage: item.error_message || undefined,
          })
        );

        if (returnedRecords.length > 0 && !resp.idempotent_replay) {
          setOrders((prev) => [...returnedRecords, ...prev]);
        }

        if ((resp.failed_count || 0) > 0) {
          const firstErr = returnedRecords.find((r) => r.errorMessage)?.errorMessage;
          setLiveOrderError(
            `Placed ${resp.placed_count || 0} live order(s), ${resp.failed_count} failed.${
              firstErr ? ` ${firstErr}` : ''
            }`
          );
          return;
        }

        setIsLiveConfirmOpen(false);
        setLiveOrderError(null);
        setActiveTab('ORDERS');
      } finally {
        setIsPlacingLiveOrder(false);
      }
    },
    [
      legs,
      isPlacingLiveOrder,
      liveOrderIdempotencyKey,
      feedConfig.restUrl,
      feedConfig.apiToken,
      upstoxToken,
      upstoxSessionId,
    ]
  );

  const handleAddCustomLeg = () => {
    const atmRow = chain.find((r) => r.strike === atmStrike) || chain[0];
    const strike = atmRow ? atmRow.strike : atmStrike;
    const entryPrice = atmRow ? atmRow.call.ltp : 100;
    setLegs((prev) => [
      ...prev,
      {
        id: `leg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol,
        side: 'BUY',
        type: 'CE',
        strike,
        expiry: selectedExpiry.id,
        lots: 1,
        entryPrice,
        enabled: true,
      },
    ]);
  };

  const handleInspectStrikeChart = (strike: number, type: OptionType) => {
    setCandleChartTarget({
      mode: 'OPTION',
      strike,
      optionType: type,
      nonce: Date.now(),
    });
    setIsFloatingChartOpen(true);
    setIsFloatingChartMinimized(false);
    if (alwaysChartFullscreen) setIsFloatingChartMaximized(true);
  };

  const handleOpenSpotChart = () => {
    setCandleChartTarget({
      mode: 'SPOT',
      nonce: Date.now(),
    });
    setIsFloatingChartOpen(true);
    setIsFloatingChartMinimized(false);
    if (alwaysChartFullscreen) setIsFloatingChartMaximized(true);
  };

  const handleOpenFutChart = () => {
    setCandleChartTarget({
      mode: 'FUT',
      nonce: Date.now(),
    });
    setIsFloatingChartOpen(true);
    setIsFloatingChartMinimized(false);
    if (alwaysChartFullscreen) setIsFloatingChartMaximized(true);
  };

  const handleUpdateLeg = (id: string, patch: Partial<StrategyLeg>) => {
    setLegs((prev) =>
      prev.map((leg) => (leg.id === id ? { ...leg, ...patch } : leg))
    );
  };

  const handleRemoveLeg = (id: string) => {
    setLegs((prev) => prev.filter((leg) => leg.id !== id));
  };

  const handleApplyPreset = (preset: StrategyPresetKey) => {
    setLegs(createPresetStrategy(preset, chain, spot, selectedExpiry.id, symbol));
  };

  const handleSelectTradeTool = (tool: TradeSubTool) => {
    setTradeSubTool(tool);
    setActiveTab('TRADE');
    setIsBasketOpen(false);
  };

  const handleSelectAnalyseTool = (tool: AnalyseSubTool) => {
    if (tool === 'OPTION_CHAIN') {
      setActiveTab('OPTION_CHAIN');
      return;
    }
    if (tool === 'LIVE_OPTIONS_CHARTS') {
      setCandleChartTarget({
        mode: 'SPOT',
        nonce: Date.now(),
      });
    }
    setAnalyseSubTool(tool);
    setActiveTab('ANALYSE');
    setIsBasketOpen(false);
  };

  const handleLoadStrategyIntoBuilder = (nextLegs: StrategyLeg[]) => {
    const cloned = nextLegs.map((leg, idx) => ({
      ...leg,
      id: `leg-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    }));
    setLegs(cloned);
    setTradeSubTool('STRATEGY_BUILDER');
    setActiveTab('TRADE');
    setIsBasketOpen(false);
  };

  const handleSaveDraft = (name: string, draftLegs: StrategyLeg[]) => {
    if (draftLegs.length === 0) return;
    const now = new Date().toLocaleTimeString('en-IN', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
    });
    const cloned = draftLegs.map((leg, idx) => ({
      ...leg,
      id: `draft-leg-${Date.now()}-${idx}`,
    }));
    setDraftPortfolios((prev) => [
      {
        id: `draft-${Date.now()}`,
        name,
        symbol: cloned[0]?.symbol || symbol,
        createdAt: `Today, ${now}`,
        mode: tradingMode,
        legs: cloned,
      },
      ...prev,
    ]);
  };

  const handleCreateSampleDraft = (preset: StrategyPresetKey) => {
    const presetLabels: Record<StrategyPresetKey, string> = {
      BULL_CALL_SPREAD: 'Bull Call Spread',
      IRON_CONDOR: 'Iron Condor',
      LONG_STRADDLE: 'Long Straddle',
      SHORT_STRANGLE: 'Short Strangle',
    };
    const generated = createPresetStrategy(
      preset,
      chain,
      spot,
      selectedExpiry.id,
      symbol
    );
    handleSaveDraft(`${symbol} ${presetLabels[preset]}`, generated);
  };

  const handleApplyManualSnapshot = useCallback(
    (
      rawPayload: unknown
    ): { ok: boolean; strikesCount: number; spot?: number; error?: string } => {
      const parsed = parseIncomingFeedPayload(
        rawPayload,
        market.chain,
        market.spot,
        selectedExpiry.daysToExpiry
      );

      const hasChain = Boolean(parsed?.chain && parsed.chain.length > 0);
      const hasSpot = parsed?.spot !== undefined;

      if (!parsed || (!hasChain && !hasSpot)) {
        return {
          ok: false,
          strikesCount: 0,
          error:
            'No recognizable strikes (strike / strike_price) or spot price found in JSON.',
        };
      }

      closeSocket();
      setFeedMode('MOCK');
      setLiveStatus('MOCK');
      setLiveError(null);
      setIsSimRunning(false);

      setMarket((prev) => ({
        ...prev,
        spot: parsed.spot ?? prev.spot,
        prevClose: parsed.prevClose ?? prev.prevClose,
        futPrice: parsed.futPrice ?? prev.futPrice,
        indiaVix: parsed.indiaVix ?? prev.indiaVix,
        ivp: parsed.ivp ?? prev.ivp,
        pcrOverride: parsed.pcr ?? (parsed.chain ? undefined : prev.pcrOverride),
        maxPainOverride:
          parsed.maxPain ?? (parsed.chain ? undefined : prev.maxPainOverride),
        chain: parsed.chain ?? prev.chain,
      }));

      const strikesCount = parsed.chain?.length ?? market.chain.length;
      const spotText =
        parsed.spot !== undefined ? ` · Spot ${parsed.spot.toFixed(2)}` : '';
      setManualSnapshotBanner(
        `Rendered pasted JSON snapshot (${strikesCount} strikes${spotText}). Simulation ticks paused.`
      );
      setActiveTab('OPTION_CHAIN');

      return {
        ok: true,
        strikesCount,
        spot: parsed.spot,
      };
    },
    [closeSocket, market.chain, market.spot, selectedExpiry.daysToExpiry]
  );

  const oiUnreadCount = useMemo(
    () => oiAlerts.filter((a) => !a.read).length,
    [oiAlerts]
  );

  const handleOpenOiDrawer = () => {
    setIsOiDrawerOpen(true);
    setOiAlerts((prev) => prev.map((a) => (a.read ? a : { ...a, read: true })));
  };

  const handleInspectOiAlert = (alert: OiDropAlert) => {
    setOiAlerts((prev) =>
      prev.map((a) => (a.id === alert.id ? { ...a, read: true } : a))
    );
    dismissOiToast(alert.id);
    setIsOiDrawerOpen(false);
    setStrikeSearch('');
    setActiveTab('OPTION_CHAIN');

    if (alert.symbol !== symbolRef.current) {
      handleChangeSymbol(alert.symbol);
    }

    setHighlightedStrike({
      symbol: alert.symbol,
      strike: alert.strike,
      optionType: alert.optionType,
      nonce: Date.now(),
    });
  };

  const handleSimulateDropAlert = () => {
    if (!isNseMarketOpenIst() || feedModeRef.current !== 'LIVE' || !isLiveFeedActive) {
      return;
    }
    const activeChain = marketRef.current.chain;
    const centerRow =
      activeChain.find((r) => r.strike === atmStrike) ||
      activeChain[Math.floor(activeChain.length / 2)];
    const targetStrike = centerRow ? centerRow.strike : atmStrike;
    const optType: OptionType = Math.random() > 0.5 ? 'CE' : 'PE';
    const currentOi = centerRow
      ? optType === 'CE'
        ? centerRow.call.oi
        : centerRow.put.oi
      : 2_850_000;
    const dropAmount = Math.max(oiAlertConfig.minDrop, 425_000);
    const prevOi = currentOi + dropAmount;
    const dropPct = Number(((dropAmount / prevOi) * 100).toFixed(1));
    const nowMs = Date.now();

    pushOiAlerts([
      {
        id: `oi-live-test-${symbol}-${targetStrike}-${optType}-${nowMs}`,
        symbol: OI_ALERT_INDEX_LIST.includes(
          symbol as (typeof OI_ALERT_INDEX_LIST)[number]
        )
          ? symbol
          : 'NIFTY',
        expiry: selectedExpiry.id,
        strike: targetStrike,
        optionType: optType,
        dropAmount,
        dropPct,
        prevOi,
        currentOi,
        timestamp: formatIstTimestamp(nowMs),
        createdAtMs: nowMs,
        source: 'LIVE_TICK',
        read: false,
      },
    ]);
  };

  const activeLegsCount = legs.filter((l) => l.enabled).length;
  const isSplitScrollStrategyBuilder =
    activeTab === 'TRADE' && tradeSubTool === 'STRATEGY_BUILDER';

  return (
    <div
      id="top"
      className={`flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-[#090D16] text-slate-100 ${
        isSplitScrollStrategyBuilder ? 'xl:h-screen xl:overflow-hidden' : ''
      }`}
    >
      <Header
        symbol={symbol}
        activeTab={activeTab}
        activeTradeTool={tradeSubTool}
        activeAnalyseTool={analyseSubTool}
        onChangeTab={setActiveTab}
        onSelectTradeTool={handleSelectTradeTool}
        onSelectAnalyseTool={handleSelectAnalyseTool}
        activeLegsCount={activeLegsCount}
        ordersCount={orders.length}
        onOpenSettings={() => setIsFeedModalOpen(true)}
        oiUnreadCount={oiUnreadCount}
        oiSoundEnabled={oiAlertConfig.soundEnabled}
        isNseMarketOpen={nseMarketStatus.isMarketOpen}
        isLiveFeedActive={isLiveFeedActive}
        onToggleOiSound={() =>
          updateOiAlertConfig({ soundEnabled: !oiAlertConfig.soundEnabled })
        }
        onOpenOiAlerts={handleOpenOiDrawer}
        upstoxConnected={upstoxConnected}
        isConnectingUpstox={isConnectingUpstox}
        onConnectUpstox={() => void handleConnectUpstox()}
        onDisconnectUpstox={handleDisconnectUpstox}
        userProfile={userProfile}
        authAccount={authAccount}
        registeredAccountsCount={registeredAccounts.length}
        onOpenLogin={() => setAuthModalMode('LOGIN')}
        onOpenSignUp={() => setAuthModalMode('SIGNUP')}
        onOpenAccountsList={() => {
          setRegisteredAccounts(loadRegisteredAccounts());
          setIsAccountsModalOpen(true);
        }}
        onLogout={handleLogoutAll}
        tradingMode={tradingMode}
        onChangeTradingMode={handleChangeTradingMode}
      />

      {activeTab !== 'HOME' && !isSplitScrollStrategyBuilder && (
        <MarketStrip
          symbol={symbol}
          instruments={fnoInstruments}
          backendInstrumentsSynced={backendInstrumentsSynced}
          onChangeSymbol={handleChangeSymbol}
          spot={spot}
          prevClose={prevClose}
          futPrice={futPrice}
          indiaVix={indiaVix}
          ivp={ivp}
          pcr={pcr}
          maxPain={maxPain}
          expiries={expiries}
          selectedExpiryId={selectedExpiryId}
          onSelectExpiry={handleSelectExpiry}
          perLot={perLot}
          onTogglePerLot={() => setPerLot((prev) => !prev)}
          strikeSearch={strikeSearch}
          onChangeStrikeSearch={setStrikeSearch}
          feedMode={feedMode}
          onChangeFeedMode={handleChangeFeedMode}
          liveStatus={liveStatus}
          onOpenFeedSettings={() => setIsFeedModalOpen(true)}
          activeChartMode={
            isFloatingChartOpen ||
            (activeTab === 'ANALYSE' && analyseSubTool === 'LIVE_OPTIONS_CHARTS')
              ? candleChartTarget?.mode ?? 'SPOT'
              : null
          }
          onOpenSpotChart={handleOpenSpotChart}
          onOpenFutChart={handleOpenFutChart}
        />
      )}

      <main
        className={
          isSplitScrollStrategyBuilder
            ? 'flex w-full flex-1 flex-col bg-[#F4F6F9] px-3 py-2.5 sm:px-4 xl:min-h-0 xl:overflow-hidden'
            : 'mx-auto w-full max-w-[1600px] flex-1 px-4 py-3.5 sm:px-6'
        }
      >
        <ErrorBoundary
          title="OPTION CHALISA View Error"
          onReset={() => setActiveTab('HOME')}
        >
        {upstoxAuthError && (
          <div
            role="alert"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-900"
          >
            <span>{upstoxAuthError}</span>
            <button
              type="button"
              onClick={() => setUpstoxAuthError(null)}
              className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
            >
              Dismiss
            </button>
          </div>
        )}
        {rateLimitCooldownSec > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              <span className="font-medium">
                Rate limited — showing cached/fallback data
              </span>
              <span className="font-mono text-[11px] opacity-80">
                (auto-retry in {rateLimitCooldownSec}s)
              </span>
            </div>
            <button
              type="button"
              onClick={() => clearBackendRateLimit(feedConfig.restUrl)}
              className="rounded border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
            >
              Retry Now
            </button>
          </div>
        )}
        {feedMode === 'LIVE' && liveError && rateLimitCooldownSec === 0 && (
          <div
            role="status"
            className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs ${
              liveStatus === 'REST_POLLING'
                ? 'border-blue-200 bg-blue-50 text-blue-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <span className="font-mono text-[11px]">{liveError}</span>
            <div className="flex items-center gap-2 shrink-0">
              {!upstoxConnected && (
                <button
                  type="button"
                  onClick={() => void handleConnectUpstox()}
                  className="rounded border border-blue-300 bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                >
                  Connect Upstox
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFeedModalOpen(true)}
                className="rounded border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
              >
                Feed Settings
              </button>
              <button
                type="button"
                onClick={() => handleChangeFeedMode('MOCK')}
                className="rounded border border-current/25 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
              >
                Switch to Mock
              </button>
            </div>
          </div>
        )}
        {manualSnapshotBanner && (
          <div
            role="status"
            className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900"
          >
            <span className="font-mono text-[11px]">{manualSnapshotBanner}</span>
            <button
              type="button"
              onClick={() => setManualSnapshotBanner(null)}
              className="rounded border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              Dismiss
            </button>
          </div>
        )}
        {activeTab === 'HOME' && (
          <DarkScreenerHomeView
            symbol={symbol}
            spot={spot}
            prevClose={prevClose}
            futPrice={futPrice}
            indiaVix={indiaVix}
            ivp={ivp}
            pcr={pcr}
            chain={chain}
            instruments={fnoInstruments}
            liveQuotesBySymbol={liveQuotesBySymbol}
            feedMode={feedMode}
            feedConfig={feedConfig}
            liveStatus={liveStatus}
            isMarketOpen={nseMarketStatus.isMarketOpen}
            backendInstrumentsSynced={backendInstrumentsSynced}
            upstoxConnected={upstoxConnected}
            authAccount={authAccount}
            registeredAccountsCount={registeredAccounts.length}
            onOpenLogin={() => setAuthModalMode('LOGIN')}
            onOpenSignUp={() => setAuthModalMode('SIGNUP')}
            onOpenAccountsList={() => {
              setRegisteredAccounts(loadRegisteredAccounts());
              setIsAccountsModalOpen(true);
            }}
            onLogout={handleLogoutAll}
            onConnectUpstox={() => void handleConnectUpstox()}
            onChangeFeedMode={handleChangeFeedMode}
            onOpenFeedSettings={() => setIsFeedModalOpen(true)}
            onSelectSymbol={(sym) => {
              const cleanSym = sym.trim().toUpperCase();
              if (cleanSym && cleanSym !== symbol) {
                handleChangeSymbol(cleanSym);
              }
            }}
            onOpenOptionChain={(sym) => {
              const cleanSym = (sym || symbol).trim().toUpperCase();
              if (cleanSym && cleanSym !== symbol) {
                handleChangeSymbol(cleanSym);
              }
              setIsFloatingChartOpen(false);
              setIsFloatingChartMinimized(false);
              setActiveTab('OPTION_CHAIN');
            }}
            onOpenStrategy={(sym, tool = 'STRATEGY_BUILDER') => {
              const cleanSym = (sym || symbol).trim().toUpperCase();
              if (cleanSym && cleanSym !== symbol) {
                handleChangeSymbol(cleanSym);
              }
              handleSelectTradeTool(tool);
            }}
            onOpenChart={(sym, scannerCtx) => {
              const cleanSym = sym.trim().toUpperCase();
              if (!cleanSym) return;
              if (cleanSym !== symbol) {
                handleChangeSymbol(cleanSym);
              }
              setCandleChartTarget({
                mode: 'SPOT',
                timeframe: scannerCtx?.timeframe,
                scannerIndicators: scannerCtx?.indicators,
                nonce: Date.now(),
              });
              setIsFloatingChartOpen(true);
              setIsFloatingChartMinimized(false);
              if (alwaysChartFullscreen) setIsFloatingChartMaximized(true);
            }}
            onOpenAnalyseTool={(tool, sym) => {
              const cleanSym = (sym || symbol).trim().toUpperCase();
              if (cleanSym && cleanSym !== symbol) {
                handleChangeSymbol(cleanSym);
              }
              handleSelectAnalyseTool(tool);
            }}
            onSyncSymbols={(syms) => void syncSymbolsBatch(syms, false)}
          />
        )}
        {activeTab === 'OPTION_CHAIN' && (
          <OptionChainTable
            symbol={symbol}
            selectedExpiryId={selectedExpiryId}
            chain={chain}
            atmStrike={atmStrike}
            spot={spot}
            legs={legs}
            chainViewMode={chainViewMode}
            showOIBars={showOIBars}
            showIVColumn={showIVColumn}
            perLot={perLot}
            strikeSearch={strikeSearch}
            highlightedStrike={highlightedStrike}
            onAddLeg={handleAddLeg}
            onInspectStrikeChart={handleInspectStrikeChart}
            upstoxConnected={upstoxConnected}
            isConnectingUpstox={isConnectingUpstox}
            onConnectUpstox={() => void handleConnectUpstox()}
          />
        )}

        {activeTab === 'TRADE' && (
          <div
            className={
              isSplitScrollStrategyBuilder
                ? 'flex flex-col gap-3 xl:min-h-0 xl:flex-1 xl:overflow-hidden'
                : 'space-y-4'
            }
          >
            {/* Compact Sub-Tool Strip inside Trade Tab (hidden in Strategy Builder for clean Sensibull layout) */}
            {!isSplitScrollStrategyBuilder && (
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0F1623] px-3 py-1.5">
                {(
                  [
                    ['STRATEGY_BUILDER', 'Strategy Builder'],
                    ['STRATEGY_WIZARD', 'Strategy Wizard'],
                    ['EXPIRY_TRADES', 'Expiry Trades'],
                    ['EASY_OPTIONS', 'Easy Options'],
                    ['DRAFT_PORTFOLIOS', 'Draft Portfolios'],
                    ['MINDFUL_TRADING', 'Mindful Trading'],
                    ['LEARN_STRATEGIES', 'Learn Strategies'],
                    ['LEARN_TRADING', 'Learn Trading'],
                    ['VERIFIED_PNL', 'Verified P&L'],
                  ] as const
                ).map(([toolKey, label]) => {
                  const active = tradeSubTool === toolKey;
                  return (
                    <button
                      key={toolKey}
                      type="button"
                      onClick={() => setTradeSubTool(toolKey)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-[#182236] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {tradeSubTool === 'STRATEGY_BUILDER' && (
              <>
                <div className="grid grid-cols-1 items-start gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-12 xl:items-stretch xl:overflow-hidden">
                  <div className="xl:col-span-5 xl:h-full xl:min-h-0 xl:overflow-hidden">
                    <StrategyBuilder
                      symbol={symbol}
                      instruments={fnoInstruments}
                      onChangeSymbol={handleChangeSymbol}
                      prevClose={prevClose}
                      futPrice={futPrice}
                      pcr={pcr}
                      maxPain={maxPain}
                      selectedExpiryId={selectedExpiryId}
                      onSelectExpiry={handleSelectExpiry}
                      onOpenSpotChart={handleOpenSpotChart}
                      onOpenSettings={() => setIsFeedModalOpen(true)}
                      backendInstrumentsSynced={backendInstrumentsSynced}
                      legs={legs}
                      chain={chain}
                      expiries={expiries}
                      metrics={strategyMetrics}
                      spot={spot}
                      selectedLegId={selectedLegId}
                      onSelectLeg={setSelectedLegId}
                      onEditInChain={(leg) => handleEditStrategyInOptionChain(leg)}
                      onApplyPreset={handleApplyPreset}
                      onAddCustomLeg={handleAddCustomLeg}
                      onUpdateLeg={handleUpdateLeg}
                      onRemoveLeg={handleRemoveLeg}
                      onClearLegs={() => {
                        setLegs([]);
                        setSelectedLegId(null);
                      }}
                      orders={orders}
                      draftPortfolios={draftPortfolios}
                      onLoadStrategy={handleLoadStrategyIntoBuilder}
                      onSaveDraft={handleSaveDraft}
                      onDeleteDraft={(id) =>
                        setDraftPortfolios((prev) => prev.filter((d) => d.id !== id))
                      }
                      onTradeAll={handleTradeAllAction}
                      tradingMode={tradingMode}
                      onChangeTradingMode={handleChangeTradingMode}
                      onLearnStrategies={() => setTradeSubTool('LEARN_STRATEGIES')}
                    />
                  </div>
                  <div className="xl:col-span-7 xl:h-full xl:min-h-0 xl:overflow-hidden">
                    <PayoffChart
                      symbol={symbol}
                      legs={legs}
                      chain={chain}
                      expiries={expiries}
                      spot={spot}
                      futPrice={futPrice}
                      expiry={selectedExpiry}
                      metrics={strategyMetrics}
                      liveChainsByKey={liveChainsByKey}
                      activeExpiryId={selectedExpiry.id}
                      onEditInChain={() => handleEditStrategyInOptionChain()}
                    />
                  </div>
                </div>

                <div className="shrink-0 rounded-lg border border-slate-200 bg-white shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                    <div className="text-xs">
                      <span className="font-semibold text-slate-800">
                        Option Chain Quick Picker
                      </span>
                      <span className="ml-2 text-slate-500">
                        Click B or S on any strike to add, switch, or remove legs in your strategy
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowChainInTrade((prev) => !prev)}
                      className="rounded-md border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {showChainInTrade ? 'Hide Option Chain' : 'Show Option Chain'}
                    </button>
                  </div>
                  {showChainInTrade && (
                    <div className="border-t border-slate-200 xl:max-h-[38vh] xl:overflow-y-auto overscroll-contain">
                      <OptionChainTable
                        symbol={symbol}
                        selectedExpiryId={selectedExpiryId}
                        chain={chain}
                        atmStrike={atmStrike}
                        spot={spot}
                        legs={legs}
                        chainViewMode={chainViewMode}
                        showOIBars={showOIBars}
                        showIVColumn={showIVColumn}
                        perLot={perLot}
                        strikeSearch={strikeSearch}
                        onAddLeg={handleAddLeg}
                        onInspectStrikeChart={handleInspectStrikeChart}
                        upstoxConnected={upstoxConnected}
                        isConnectingUpstox={isConnectingUpstox}
                        onConnectUpstox={() => void handleConnectUpstox()}
                      />
                    </div>
                  )}
                </div>
                <p className="shrink-0 text-center text-[11px] text-slate-500">
                  Analytics &amp; charting tool only. F&amp;O trading involves market risk.
                </p>
              </>
            )}

            {tradeSubTool === 'STRATEGY_WIZARD' && (
              <StrategyWizardView
                symbol={symbol}
                spot={spot}
                chain={chain}
                expiries={expiries}
                selectedExpiryId={selectedExpiryId}
                onLoadStrategy={handleLoadStrategyIntoBuilder}
                onSaveDraft={handleSaveDraft}
              />
            )}

            {tradeSubTool === 'EXPIRY_TRADES' && (
              <ExpiryTradesView
                symbol={symbol}
                spot={spot}
                maxPain={maxPain}
                chain={chain}
                expiries={expiries}
                selectedExpiryId={selectedExpiryId}
                onLoadStrategy={handleLoadStrategyIntoBuilder}
                onSaveDraft={handleSaveDraft}
              />
            )}

            {tradeSubTool === 'EASY_OPTIONS' && (
              <EasyOptionsView
                symbol={symbol}
                spot={spot}
                chain={chain}
                expiries={expiries}
                selectedExpiryId={selectedExpiryId}
                onLoadStrategy={handleLoadStrategyIntoBuilder}
                onSaveDraft={handleSaveDraft}
              />
            )}

            {tradeSubTool === 'DRAFT_PORTFOLIOS' && (
              <DraftPortfoliosView
                symbol={symbol}
                spot={spot}
                chain={chain}
                liveChainsByKey={liveChainsByKey}
                expiries={expiries}
                selectedExpiry={selectedExpiry}
                currentLegs={legs}
                drafts={draftPortfolios}
                tradingMode={tradingMode}
                onSaveCurrentAsDraft={(name) => handleSaveDraft(name, legs)}
                onCreateSampleDraft={handleCreateSampleDraft}
                onLoadDraft={handleLoadStrategyIntoBuilder}
                onDeleteDraft={(id) =>
                  setDraftPortfolios((prev) => prev.filter((d) => d.id !== id))
                }
              />
            )}

            {tradeSubTool === 'MINDFUL_TRADING' && (
              <MindfulTradingView
                ordersCount={orders.length}
                metrics={strategyMetrics}
                hasActiveLegs={activeLegsCount > 0}
              />
            )}

            {(tradeSubTool === 'LEARN_STRATEGIES' ||
              tradeSubTool === 'LEARN_TRADING') && (
              <LearnOptionsView
                mode={tradeSubTool === 'LEARN_STRATEGIES' ? 'STRATEGIES' : 'TRADING'}
                onTryPreset={(preset) => {
                  handleApplyPreset(preset);
                  setTradeSubTool('STRATEGY_BUILDER');
                }}
              />
            )}

            {tradeSubTool === 'VERIFIED_PNL' && (
              <VerifiedPnlView
                symbol={symbol}
                activeExpiryId={selectedExpiryId}
                chain={chain}
                liveChainsByKey={liveChainsByKey}
                legs={legs}
                orders={orders}
              />
            )}
          </div>
        )}

        {activeTab === 'ANALYSE' && (
          <div className="space-y-4">
            {/* Compact Sub-Tool Strip inside Analyse Tab */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0F1623] px-3 py-2">
              {(
                [
                  ['OPEN_INTEREST', 'Open Interest'],
                  ['MULTI_STRIKE_OI', 'Multi Strike OI'],
                  ['FII_DII_DATA', 'FII DII Data'],
                  ['LIVE_OPTIONS_CHARTS', 'Live Options Charts'],
                  ['MULTI_STRADDLE_STRANGLE', 'Straddle–Strangle'],
                  ['STOCK_DATA', 'Stock Data'],
                  ['SCREENER', 'Scanner'],
                  ['TECHNICAL_SIGNALS', 'Technical Signals'],
                  ['MARKET_ANALYSIS', 'Market Analysis'],
                  ['IV_CHART', 'IV Chart'],
                  ['STOCK_MARKET_CALENDAR', 'Calendar'],
                  ['HEATMAP', 'Heatmap'],
                ] as const
              ).map(([toolKey, label]) => {
                const active = analyseSubTool === toolKey;
                return (
                  <button
                    key={toolKey}
                    type="button"
                    onClick={() => setAnalyseSubTool(toolKey)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-[#182236] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {analyseSubTool === 'OPEN_INTEREST' && (
              <OpenInterestView
                symbol={symbol}
                spot={spot}
                pcr={pcr}
                maxPain={maxPain}
                chain={chain}
              />
            )}

            {analyseSubTool === 'MULTI_STRIKE_OI' && (
              <MultiStrikeOIView symbol={symbol} spot={spot} chain={chain} />
            )}

            {analyseSubTool === 'FII_DII_DATA' && <FiiDiiDataView />}

            {analyseSubTool === 'LIVE_OPTIONS_CHARTS' && (
              <ErrorBoundary title="Candlestick Chart Error">
                <LiveCandlestickChart
                  symbol={symbol}
                  instruments={fnoInstruments}
                  onChangeSymbol={handleChangeSymbol}
                  spot={spot}
                  prevClose={prevClose}
                  futPrice={futPrice}
                  chain={chain}
                  expiries={expiries}
                  selectedExpiryId={selectedExpiryId}
                  onSelectExpiry={handleSelectExpiry}
                  feedMode={feedMode}
                  feedConfig={feedConfig}
                  liveStatus={liveStatus}
                  chartTarget={candleChartTarget}
                  onAddLeg={(side, type, strike, ltp) => {
                    handleAddLeg(side, type, strike, ltp);
                    setIsBasketOpen(true);
                  }}
                  liveQuotesBySymbol={liveQuotesBySymbol}
                  onSyncSymbols={(syms) => void syncSymbolsBatch(syms, false)}
                />
              </ErrorBoundary>
            )}

            {analyseSubTool === 'MULTI_STRADDLE_STRANGLE' && (
              <MultiStraddleStrangleView symbol={symbol} spot={spot} chain={chain} />
            )}

            {analyseSubTool === 'STOCK_DATA' && (
              <StockDataView
                activeSymbol={symbol}
                spot={spot}
                prevClose={prevClose}
                pcr={pcr}
                chain={chain}
                instruments={fnoInstruments}
                liveQuotesBySymbol={liveQuotesBySymbol}
                feedMode={feedMode}
                liveStatus={liveStatus}
                onSyncSymbols={(syms) => void syncSymbolsBatch(syms, false)}
                onOpenIndexChain={(sym) => {
                  handleChangeSymbol(sym);
                  setActiveTab('OPTION_CHAIN');
                }}
              />
            )}

            {analyseSubTool === 'SCREENER' && (
              <CustomScannerView
                instruments={fnoInstruments}
                feedMode={feedMode}
                feedConfig={feedConfig}
                isMarketOpen={nseMarketStatus.isMarketOpen}
                onOpenSymbolChart={(sym, scannerCtx) => {
                  const cleanSym = sym.trim().toUpperCase();
                  if (!cleanSym) return;
                  if (cleanSym !== symbol) {
                    handleChangeSymbol(cleanSym);
                  }
                  setCandleChartTarget({
                    mode: 'SPOT',
                    timeframe: scannerCtx?.timeframe,
                    scannerIndicators: scannerCtx?.indicators,
                    nonce: Date.now(),
                  });
                  setIsFloatingChartOpen(true);
                  setIsFloatingChartMinimized(false);
                  if (alwaysChartFullscreen) setIsFloatingChartMaximized(true);
                }}
                onOpenSymbolOptionChain={(sym) => {
                  const cleanSym = sym.trim().toUpperCase();
                  if (!cleanSym) return;
                  if (cleanSym !== symbol) {
                    handleChangeSymbol(cleanSym);
                  }
                  setIsFloatingChartOpen(false);
                  setIsFloatingChartMinimized(false);
                  setActiveTab('OPTION_CHAIN');
                }}
              />
            )}

            {analyseSubTool === 'TECHNICAL_SIGNALS' && (
              <TechnicalSignalsView
                symbol={symbol}
                spot={spot}
                prevClose={prevClose}
                pcr={pcr}
                feedMode={feedMode}
                feedConfig={feedConfig}
              />
            )}

            {analyseSubTool === 'MARKET_ANALYSIS' && (
              <MarketAnalysisView
                symbol={symbol}
                spot={spot}
                prevClose={prevClose}
                indiaVix={indiaVix}
                pcr={pcr}
                maxPain={maxPain}
                instruments={fnoInstruments}
                liveQuotesBySymbol={liveQuotesBySymbol}
                feedMode={feedMode}
              />
            )}

            {analyseSubTool === 'IV_CHART' && (
              <IVChartView
                symbol={symbol}
                spot={spot}
                indiaVix={indiaVix}
                ivp={ivp}
                chain={chain}
              />
            )}

            {analyseSubTool === 'STOCK_MARKET_CALENDAR' && (
              <StockMarketCalendarView symbol={symbol} expiries={expiries} />
            )}

            {analyseSubTool === 'HEATMAP' && (
              <HeatmapView
                activeSymbol={symbol}
                spot={spot}
                prevClose={prevClose}
                pcr={pcr}
                chain={chain}
                instruments={fnoInstruments}
                liveQuotesBySymbol={liveQuotesBySymbol}
                feedMode={feedMode}
                onSyncSymbols={(syms) => void syncSymbolsBatch(syms, false)}
                onOpenIndexChain={(sym) => {
                  handleChangeSymbol(sym);
                  setActiveTab('OPTION_CHAIN');
                }}
              />
            )}
          </div>
        )}

        {activeTab === 'WATCHLIST' && (
          <WatchlistView
            activeSymbol={symbol}
            spot={spot}
            prevClose={prevClose}
            indiaVix={indiaVix}
            pcr={pcr}
            chain={chain}
            instruments={fnoInstruments}
            liveQuotesBySymbol={liveQuotesBySymbol}
            feedMode={feedMode}
            liveStatus={liveStatus}
            onRefresh={() => refreshWatchlistLive(true)}
            onSelectSymbol={(sym) => {
              handleChangeSymbol(sym);
              setActiveTab('OPTION_CHAIN');
            }}
          />
        )}

        {activeTab === 'POSITIONS' && (
          <PositionsView
            legs={legs}
            orders={orders}
            tradingMode={tradingMode}
            activeSymbol={symbol}
            activeExpiryId={selectedExpiryId}
            chain={chain}
            liveChainsByKey={liveChainsByKey}
            liveQuotesBySymbol={liveQuotesBySymbol}
            feedMode={feedMode}
            liveStatus={liveStatus}
            onRefresh={refreshOffActiveContracts}
            onGoAnalyse={() => {
              setTradeSubTool('STRATEGY_BUILDER');
              setActiveTab('TRADE');
            }}
          />
        )}

        {activeTab === 'ORDERS' && (
          <OrdersView
            orders={orders}
            tradingMode={tradingMode}
            activeSymbol={symbol}
            activeExpiryId={selectedExpiryId}
            chain={chain}
            liveChainsByKey={liveChainsByKey}
            feedMode={feedMode}
            liveStatus={liveStatus}
            onRefresh={refreshOffActiveContracts}
            onClearOrders={() => setOrders([])}
          />
        )}
        </ErrorBoundary>
      </main>

      {!isSplitScrollStrategyBuilder && (
        <FooterBar
          chainViewMode={chainViewMode}
          onChangeChainViewMode={(mode) => {
            setChainViewMode(mode);
            if (activeTab !== 'OPTION_CHAIN' && activeTab !== 'TRADE') {
              setActiveTab('OPTION_CHAIN');
            }
          }}
          showOIBars={showOIBars}
          onToggleOIBars={() => setShowOIBars((prev) => !prev)}
          showIVColumn={showIVColumn}
          onToggleIVColumn={() => setShowIVColumn((prev) => !prev)}
          isLiveChartsActive={
            isFloatingChartOpen ||
            (activeTab === 'ANALYSE' && analyseSubTool === 'LIVE_OPTIONS_CHARTS')
          }
          onOpenLiveCharts={() => {
            setCandleChartTarget({
              mode: 'SPOT',
              nonce: Date.now(),
            });
            setIsFloatingChartOpen(true);
            setIsFloatingChartMinimized(false);
            if (alwaysChartFullscreen) setIsFloatingChartMaximized(true);
          }}
          onOpenSettings={() => setIsFeedModalOpen(true)}
        />
      )}

      {activeTab !== 'TRADE' &&
        (activeTab !== 'ANALYSE' || analyseSubTool === 'LIVE_OPTIONS_CHARTS') &&
        (legs.length > 0 || isBasketOpen) && (
          <BasketDrawer
            symbol={symbol}
            legs={legs}
            chain={chain}
            expiries={expiries}
            metrics={strategyMetrics}
            isOpen={isBasketOpen}
            onToggleOpen={() => setIsBasketOpen((prev) => !prev)}
            onUpdateLeg={handleUpdateLeg}
            onRemoveLeg={handleRemoveLeg}
            onClearLegs={() => {
              setLegs([]);
              setIsBasketOpen(false);
            }}
            onAnalyse={() => {
              setIsBasketOpen(false);
              setTradeSubTool('STRATEGY_BUILDER');
              setActiveTab('TRADE');
            }}
            onExecutePaperTrade={handleTradeAllAction}
            onGoOrders={() => {
              setIsBasketOpen(false);
              setActiveTab('ORDERS');
            }}
          />
        )}

      <FloatingChartWindow
        isOpen={isFloatingChartOpen}
        isMinimized={isFloatingChartMinimized}
        isMaximized={isFloatingChartMaximized}
        alwaysFullscreen={alwaysChartFullscreen}
        onToggleAlwaysFullscreen={(next) => {
          setAlwaysChartFullscreen(next);
          setIsFloatingChartMaximized(next);
          try {
            window.localStorage.setItem(
              'option_chalisa_chart_fullscreen',
              next ? '1' : '0'
            );
          } catch {
            // ignore storage errors
          }
        }}
        onOpenSettings={() => setIsFeedModalOpen(true)}
        onMinimize={() => {
          setIsFloatingChartMinimized(true);
          setIsFloatingChartMaximized(false);
        }}
        onRestore={() => setIsFloatingChartMinimized(false)}
        onToggleMaximize={() => {
          setIsFloatingChartMinimized(false);
          setIsFloatingChartMaximized((prev) => !prev);
        }}
        onClose={() => {
          setIsFloatingChartOpen(false);
          setIsFloatingChartMinimized(false);
          setIsFloatingChartMaximized(false);
        }}
        symbol={symbol}
        instruments={fnoInstruments}
        onChangeSymbol={handleChangeSymbol}
        spot={spot}
        prevClose={prevClose}
        futPrice={futPrice}
        chain={chain}
        expiries={expiries}
        selectedExpiryId={selectedExpiryId}
        onSelectExpiry={handleSelectExpiry}
        feedMode={feedMode}
        feedConfig={feedConfig}
        liveStatus={liveStatus}
        chartTarget={candleChartTarget}
        onAddLeg={(side, type, strike, ltp) => {
          handleAddLeg(side, type, strike, ltp);
          setIsBasketOpen(true);
        }}
        liveQuotesBySymbol={liveQuotesBySymbol}
        onSyncSymbols={(syms) => void syncSymbolsBatch(syms, false)}
      />

      <FeedConfigModal
        isOpen={isFeedModalOpen}
        onClose={() => setIsFeedModalOpen(false)}
        config={feedConfig}
        feedMode={feedMode}
        isSimRunning={isSimRunning}
        onToggleSimRunning={() => setIsSimRunning((prev) => !prev)}
        liveStatus={liveStatus}
        liveError={liveError}
        onConnectLive={(nextCfg) => {
          const sanitizedCfg: FeedConfig = {
            ...nextCfg,
            restUrl: nextCfg.restUrl.trim().replace(/\/+$/, ''),
            wsUrl: sanitizeWebSocketUrl(nextCfg.wsUrl),
          };
          liveOiBaselineRef.current.clear();
          userForcedMockRef.current = false;
          setStoredUserForcedMock(false);
          setManualSnapshotBanner(null);
          setFeedConfig(sanitizedCfg);
          feedConfigRef.current = sanitizedCfg;
          setStoredFeedConfig(sanitizedCfg);
          if (sanitizedCfg.apiToken.trim()) {
            setStoredUpstoxLoggedOut(false);
            setStoredUpstoxToken(sanitizedCfg.apiToken);
            setUpstoxToken(sanitizedCfg.apiToken.trim());
          }
          setFeedMode('LIVE');
          connectWebSocket(sanitizedCfg, false);
          const seq = ++syncSeqRef.current;
          void syncSymbolFromBackend(symbolRef.current, sanitizedCfg, seq);
        }}
        onDisconnectLive={() => {
          liveOiBaselineRef.current.clear();
          userForcedMockRef.current = true;
          setStoredUserForcedMock(true);
          closeSocket();
          setFeedMode('MOCK');
          setLiveStatus('MOCK');
          setLiveError(null);
        }}
        onApplyManualSnapshot={handleApplyManualSnapshot}
      />

      <OiAlertToast
        toasts={oiToasts}
        onInspectAlert={handleInspectOiAlert}
        onDismissToast={dismissOiToast}
      />

      <OiAlertsDrawer
        isOpen={isOiDrawerOpen}
        onClose={() => setIsOiDrawerOpen(false)}
        alerts={oiAlerts}
        config={oiAlertConfig}
        onUpdateConfig={updateOiAlertConfig}
        onInspectAlert={handleInspectOiAlert}
        onMarkAllRead={() =>
          setOiAlerts((prev) => prev.map((a) => (a.read ? a : { ...a, read: true })))
        }
        onClearAlerts={() => {
          setOiAlerts([]);
          setOiToasts([]);
          oiExternalIdsRef.current.clear();
        }}
        onTestSound={playOiDropChime}
        onSimulateDropAlert={handleSimulateDropAlert}
        wsConnected={oiWsConnected}
        isMarketOpen={nseMarketStatus.isMarketOpen}
        istTimeLabel={nseMarketStatus.istTimeLabel}
        isLiveFeedActive={isLiveFeedActive}
        feedMode={feedMode}
        oiWsUrl={deriveOiAlertsWsUrl(feedConfig.wsUrl || feedConfig.restUrl)}
        upstoxConnected={upstoxConnected}
        isConnectingUpstox={isConnectingUpstox}
        onConnectUpstox={() => void handleConnectUpstox()}
      />

      <AuthModal
        isOpen={authModalMode !== null}
        initialMode={authModalMode || 'LOGIN'}
        onClose={() => setAuthModalMode(null)}
        onAuthenticated={handleAuthSuccess}
        upstoxConnected={upstoxConnected}
        isConnectingUpstox={isConnectingUpstox}
        onConnectUpstox={() => void handleConnectUpstox()}
      />

      <RegisteredAccountsModal
        isOpen={isAccountsModalOpen}
        onClose={() => setIsAccountsModalOpen(false)}
        accounts={registeredAccounts}
        currentAccountId={authAccount?.id}
        onToggleStatus={handleToggleAccountStatus}
        onDeleteAccount={handleDeleteAccountRecord}
        onOpenSignUp={() => setAuthModalMode('SIGNUP')}
      />

      <LiveOrderConfirmModal
        isOpen={isLiveConfirmOpen}
        symbol={symbol}
        legs={legs}
        metrics={strategyMetrics}
        idempotencyKey={liveOrderIdempotencyKey}
        upstoxConnected={upstoxConnected}
        isSubmitting={isPlacingLiveOrder}
        errorMessage={liveOrderError}
        onCancel={() => {
          if (!isPlacingLiveOrder) {
            setIsLiveConfirmOpen(false);
            setLiveOrderError(null);
          }
        }}
        onConnectUpstox={() => void handleConnectUpstox()}
        onConfirm={(opts) => void handleConfirmLiveOrders(opts)}
      />
    </div>
  );
}
