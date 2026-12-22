export type OptionType = 'CE' | 'PE';
export type TradeSide = 'BUY' | 'SELL';
export type FeedMode = 'MOCK' | 'LIVE';
export type LiveConnectionStatus =
  | 'MOCK'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'REST_POLLING'
  | 'RECONNECTING'
  | 'ERROR';

export type NavTabKey =
  | 'HOME'
  | 'OPTION_CHAIN'
  | 'TRADE'
  | 'ANALYSE'
  | 'WATCHLIST'
  | 'POSITIONS'
  | 'ORDERS';

export type ChainViewMode = 'LTP' | 'GREEKS' | 'ALL';

export interface OptionContractData {
  ltp: number;
  ltpChangePct: number;
  iv: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  oi: number;          // contracts
  oiChange: number;    // contracts
  oiChangePct: number; // percentage
  volume: number;
}

export interface OptionChainRow {
  strike: number;
  call: OptionContractData;
  put: OptionContractData;
}

export interface ExpiryOption {
  id: string;
  label: string;
  shortLabel: string;
  daysToExpiry: number;
  isMonthly: boolean;
  ivMultiplier: number;
}

export interface StrategyLeg {
  id: string;
  symbol: string;
  side: TradeSide;
  type: OptionType;
  strike: number;
  expiry: string;
  lots: number;
  entryPrice: number;
  enabled: boolean;
}

export type TradingMode = 'virtual' | 'live';

export interface OrderRecord {
  id: string;
  timestamp: string;
  symbol: string;
  expiry?: string;
  side: TradeSide;
  type: OptionType;
  strike: number;
  lots: number;
  price: number;
  status: 'EXECUTED' | 'OPEN' | 'PENDING' | 'REJECTED' | 'FAILED';
  mode?: TradingMode;
  idempotencyKey?: string;
  brokerOrderId?: string;
  errorMessage?: string;
}

export interface LiveQuoteSnapshot {
  symbol: string;
  spot: number;
  prevClose: number;
  futPrice: number;
  indiaVix?: number;
  ivp?: number;
  pcr: number;
  atmStrike: number;
  atmIv: number;
  maxPain?: number;
  oiBuildup?: string;
  source?: string;
  updatedAt: number;
}

export interface LiveChainSnapshot {
  symbol: string;
  expiry: string;
  spot: number;
  prevClose: number;
  chain: OptionChainRow[];
  updatedAt: number;
}

export interface FeedConfig {
  restUrl: string;
  wsUrl: string;
  apiToken: string;
  clientId: string;
}

export interface UserProfile {
  name: string;
  initials: string;
  userId?: string;
  email?: string;
  broker?: string;
  source?: 'UPSTOX_API' | 'BACKEND_SESSION' | 'JWT_TOKEN' | 'CLIENT_ID';
}

export interface PayoffChartPoint {
  spot: number;
  expiryPnl: number;
  targetPnl: number;
}

export interface StrategyMetrics {
  maxProfit: number | 'UNLIMITED';
  maxLoss: number | 'UNLIMITED';
  breakevens: number[];
  netPremium: number;
  netDelta: number;
  netTheta: number;
  netVega: number;
  netGamma: number;
  pop: number; // Probability of Profit (0..100%)
  estimatedMargin: number; // Estimated NSE margin in ₹
  riskRewardRatio: string;
}

export type StrategyPresetKey =
  | 'LONG_STRADDLE'
  | 'SHORT_STRANGLE'
  | 'BULL_CALL_SPREAD'
  | 'IRON_CONDOR';

export type TradeSubTool =
  | 'STRATEGY_BUILDER'
  | 'STRATEGY_WIZARD'
  | 'EXPIRY_TRADES'
  | 'EASY_OPTIONS'
  | 'DRAFT_PORTFOLIOS'
  | 'MINDFUL_TRADING'
  | 'LEARN_STRATEGIES'
  | 'LEARN_TRADING'
  | 'VERIFIED_PNL';

export interface DraftPortfolio {
  id: string;
  name: string;
  symbol: string;
  createdAt: string;
  legs: StrategyLeg[];
  mode?: TradingMode;
}

export type AnalyseSubTool =
  | 'OPTION_CHAIN'
  | 'OPEN_INTEREST'
  | 'MULTI_STRIKE_OI'
  | 'FII_DII_DATA'
  | 'LIVE_OPTIONS_CHARTS'
  | 'MULTI_STRADDLE_STRANGLE'
  | 'STOCK_DATA'
  | 'SCREENER'
  | 'TECHNICAL_SIGNALS'
  | 'MARKET_ANALYSIS'
  | 'IV_CHART'
  | 'STOCK_MARKET_CALENDAR'
  | 'HEATMAP';

export type OiAlertSource = 'WS_ALERT' | 'REST_ALERT' | 'LIVE_TICK' | 'MOCK_SIM';

export interface OiDropAlert {
  id: string;
  symbol: string;
  expiry: string;
  strike: number;
  optionType: OptionType;
  dropAmount: number; // positive contracts dropped (e.g. 425000 => -4.25 L)
  dropPct: number;
  prevOi: number;
  currentOi: number;
  timestamp: string;
  createdAtMs: number;
  source: OiAlertSource;
  read: boolean;
}

export interface OiAlertConfig {
  minDrop: number;
  maxDrop: number | null; // null = 1 Crore+ (no upper cap)
  soundEnabled: boolean;
}

export interface HighlightedStrikeTarget {
  symbol: string;
  strike: number;
  optionType: OptionType;
  nonce: number;
  reason?: 'ALERT' | 'EDIT';
}

