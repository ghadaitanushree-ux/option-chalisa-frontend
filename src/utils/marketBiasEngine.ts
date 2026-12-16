import { FnoInstrument, BUILTIN_FNO_INSTRUMENTS } from '../data/fnoInstruments';
import {
  FeedMode,
  LiveQuoteSnapshot,
  OptionChainRow,
} from '../types/options';
import { getATMStrike } from './strategyMath';
import { getBackendRateLimitRemainingMs } from './backendConfig';
import {
  CandleBar,
  formatIstDateStr,
  dateStrToIstSec,
} from './chartEngine';

export type MarketBiasInterval = '5m' | '10m' | '15m' | '1H';

export type MarketBiasIndexSymbol =
  | 'NIFTY'
  | 'BANKNIFTY'
  | 'FINNIFTY'
  | 'SENSEX'
  | 'MIDCPNIFTY'
  | 'NIFTYNXT50'
  | 'BANKEX';

export const MARKET_BIAS_INDICES: MarketBiasIndexSymbol[] = [
  'NIFTY',
  'BANKNIFTY',
  'FINNIFTY',
  'SENSEX',
  'MIDCPNIFTY',
  'NIFTYNXT50',
  'BANKEX',
];

export const MARKET_BIAS_INTERVALS: MarketBiasInterval[] = ['5m', '15m', '1H'];

export interface ConstituentSeed {
  symbol: string;
  name: string;
  sector: string;
  weightPct: number;
  fallbackSpot: number;
  fallbackChgPct: number;
}

export interface ConstituentContributionRow {
  rank: number;
  symbol: string;
  name: string;
  sector: string;
  weightPct: number;
  ltp: number;
  prevClose: number;
  chgPct: number;
  weightedPct: number;
  contributionPts: number;
  source: 'LIVE' | 'SYNCED' | 'FALLBACK';
}

export interface ContributionSeriesPoint {
  timeSec: number;
  timeLabel: string;
  contributionPts: number;
  contributionPct: number;
  indexSpot: number;
  advancers: number;
  decliners: number;
}

export interface OiIvHistogramBucket {
  bucketSec: number;
  label: string;
  spotPrice: number;      // Index / Spot price at bucket close
  ceOiDelta: number;      // + added, - unwound (contracts)
  peOiDelta: number;      // + added, - unwound (contracts)
  netOiFlow: number;      // peOiDelta - ceOiDelta (+ bullish writing, - bearish writing)
  oiAdded: number;        // total OI added (>= 0)
  oiUnwound: number;      // total OI unwound (<= 0)
  ceIvDelta: number;      // IV % point delta (+ expand, - unwind)
  peIvDelta: number;      // IV % point delta (+ expand, - unwind)
  atmIvDelta: number;     // Net ATM IV % point delta (+ add, - unwind)
  atmIvLevel: number;     // ATM IV % at bucket close
  isLiveCaptured: boolean;
}

export interface LiveBiasTickSample {
  timestampMs: number;
  contributionPts: number;
  contributionPct: number;
  indexSpot: number;
}

export interface LiveChainHistorySample {
  timestampMs: number;
  symbol: string;
  spot?: number;
  totalCeOi: number;
  totalPeOi: number;
  totalCeOiChg: number;
  totalPeOiChg: number;
  atmCeIv: number;
  atmPeIv: number;
  atmIv: number;
}

export interface MarketBiasSummary {
  indexSymbol: MarketBiasIndexSymbol;
  indexSpot: number;
  indexPrevClose: number;
  indexChgPct: number;
  totalContributionPts: number;
  totalWeightedPct: number;
  advancers: number;
  decliners: number;
  liveConstituentsCount: number;
  totalConstituentsCount: number;
  pcr: number;
  atmIv: number;
  totalOiAdded: number;
  totalOiUnwound: number;
  netCeOiDelta: number;
  netPeOiDelta: number;
  netIvChange: number;
  ivRegime: 'EXPANDING' | 'CRUSHING' | 'STABLE';
  biasVerdict:
    | 'Strong Bullish'
    | 'Mild Bullish'
    | 'Neutral / Sideways'
    | 'Mild Bearish'
    | 'Strong Bearish';
  biasScore: number; // -100 to +100
  constituents: ConstituentContributionRow[];
  contributionSeries: ContributionSeriesPoint[];
  histogramBuckets: OiIvHistogramBucket[];
}

const INDEX_TOP15_MAP: Record<MarketBiasIndexSymbol, ConstituentSeed[]> = {
  NIFTY: [
    { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Banking', weightPct: 11.84, fallbackSpot: 1742.85, fallbackChgPct: -0.64 },
    { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Banking', weightPct: 8.42, fallbackSpot: 1294.5, fallbackChgPct: -0.48 },
    { symbol: 'RELIANCE', name: 'Reliance Industries', sector: 'Energy', weightPct: 8.18, fallbackSpot: 1286.4, fallbackChgPct: -1.12 },
    { symbol: 'INFY', name: 'Infosys Ltd', sector: 'IT', weightPct: 5.76, fallbackSpot: 1876.2, fallbackChgPct: 0.74 },
    { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', sector: 'Telecom', weightPct: 4.35, fallbackSpot: 1592.4, fallbackChgPct: 0.88 },
    { symbol: 'LT', name: 'Larsen & Toubro', sector: 'Infra', weightPct: 4.12, fallbackSpot: 3584.2, fallbackChgPct: -0.95 },
    { symbol: 'ITC', name: 'ITC Ltd', sector: 'FMCG', weightPct: 4.04, fallbackSpot: 474.8, fallbackChgPct: 0.35 },
    { symbol: 'TCS', name: 'Tata Consultancy', sector: 'IT', weightPct: 3.82, fallbackSpot: 4148.6, fallbackChgPct: 0.52 },
    { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking', weightPct: 3.14, fallbackSpot: 816.45, fallbackChgPct: -1.35 },
    { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Banking', weightPct: 2.98, fallbackSpot: 1152.3, fallbackChgPct: -1.08 },
    { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking', weightPct: 2.52, fallbackSpot: 1768.9, fallbackChgPct: -0.72 },
    { symbol: 'M&M', name: 'Mahindra & Mahindra', sector: 'Auto', weightPct: 2.44, fallbackSpot: 2945.6, fallbackChgPct: 1.14 },
    { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', sector: 'FMCG', weightPct: 2.12, fallbackSpot: 2465.1, fallbackChgPct: 0.24 },
    { symbol: 'SUNPHARMA', name: 'Sun Pharma Ind.', sector: 'Pharma', weightPct: 1.94, fallbackSpot: 1812.4, fallbackChgPct: 0.62 },
    { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', sector: 'NBFC', weightPct: 1.86, fallbackSpot: 6845.5, fallbackChgPct: -1.42 },
  ],
  BANKNIFTY: [
    { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Pvt Bank', weightPct: 28.4, fallbackSpot: 1742.85, fallbackChgPct: -0.64 },
    { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Pvt Bank', weightPct: 24.1, fallbackSpot: 1294.5, fallbackChgPct: -0.48 },
    { symbol: 'SBIN', name: 'State Bank of India', sector: 'PSU Bank', weightPct: 10.6, fallbackSpot: 816.45, fallbackChgPct: -1.35 },
    { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Pvt Bank', weightPct: 9.8, fallbackSpot: 1768.9, fallbackChgPct: -0.72 },
    { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Pvt Bank', weightPct: 9.4, fallbackSpot: 1152.3, fallbackChgPct: -1.08 },
    { symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd', sector: 'Pvt Bank', weightPct: 4.8, fallbackSpot: 1018.45, fallbackChgPct: -2.12 },
    { symbol: 'BANKBARODA', name: 'Bank of Baroda', sector: 'PSU Bank', weightPct: 2.9, fallbackSpot: 242.85, fallbackChgPct: -1.16 },
    { symbol: 'PNB', name: 'Punjab National Bank', sector: 'PSU Bank', weightPct: 2.4, fallbackSpot: 104.6, fallbackChgPct: -1.38 },
    { symbol: 'FEDERALBNK', name: 'Federal Bank Ltd', sector: 'Pvt Bank', weightPct: 2.1, fallbackSpot: 196.4, fallbackChgPct: -0.55 },
    { symbol: 'AUBANK', name: 'AU Small Finance Bank', sector: 'Pvt Bank', weightPct: 1.7, fallbackSpot: 612.3, fallbackChgPct: -0.82 },
    { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank Ltd', sector: 'Pvt Bank', weightPct: 1.5, fallbackSpot: 66.8, fallbackChgPct: -1.05 },
    { symbol: 'CANBK', name: 'Canara Bank', sector: 'PSU Bank', weightPct: 1.2, fallbackSpot: 101.4, fallbackChgPct: -1.19 },
    { symbol: 'UNIONBANK', name: 'Union Bank of India', sector: 'PSU Bank', weightPct: 0.45, fallbackSpot: 121.6, fallbackChgPct: -0.92 },
    { symbol: 'INDIANB', name: 'Indian Bank', sector: 'PSU Bank', weightPct: 0.35, fallbackSpot: 538.4, fallbackChgPct: -0.68 },
    { symbol: 'YESBANK', name: 'Yes Bank Ltd', sector: 'Pvt Bank', weightPct: 0.3, fallbackSpot: 20.15, fallbackChgPct: -1.25 },
  ],
  FINNIFTY: [
    { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Banking', weightPct: 29.2, fallbackSpot: 1742.85, fallbackChgPct: -0.64 },
    { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Banking', weightPct: 21.8, fallbackSpot: 1294.5, fallbackChgPct: -0.48 },
    { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking', weightPct: 9.2, fallbackSpot: 816.45, fallbackChgPct: -1.35 },
    { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking', weightPct: 8.6, fallbackSpot: 1768.9, fallbackChgPct: -0.72 },
    { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Banking', weightPct: 8.1, fallbackSpot: 1152.3, fallbackChgPct: -1.08 },
    { symbol: 'BAJFINANCE', name: 'Bajaj Finance Ltd', sector: 'NBFC', weightPct: 6.8, fallbackSpot: 6845.5, fallbackChgPct: -1.42 },
    { symbol: 'BAJAJFINSV', name: 'Bajaj Finserv Ltd', sector: 'FinServ', weightPct: 3.4, fallbackSpot: 1642.75, fallbackChgPct: -1.18 },
    { symbol: 'JIOFIN', name: 'Jio Financial Services', sector: 'NBFC', weightPct: 2.6, fallbackSpot: 324.75, fallbackChgPct: -0.92 },
    { symbol: 'SHRIRAMFIN', name: 'Shriram Finance Ltd', sector: 'NBFC', weightPct: 2.2, fallbackSpot: 2918.4, fallbackChgPct: -0.88 },
    { symbol: 'CHOLAFIN', name: 'Cholamandalam Inv.', sector: 'NBFC', weightPct: 1.9, fallbackSpot: 1284.5, fallbackChgPct: -1.32 },
    { symbol: 'RECLTD', name: 'REC Ltd', sector: 'FinInst', weightPct: 1.6, fallbackSpot: 514.6, fallbackChgPct: -1.45 },
    { symbol: 'PFC', name: 'Power Finance Corp', sector: 'FinInst', weightPct: 1.5, fallbackSpot: 468.2, fallbackChgPct: -1.21 },
    { symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd', sector: 'Banking', weightPct: 1.3, fallbackSpot: 1018.45, fallbackChgPct: -2.12 },
    { symbol: 'BSE', name: 'BSE Ltd', sector: 'Exchanges', weightPct: 1.0, fallbackSpot: 4620.8, fallbackChgPct: 2.15 },
    { symbol: 'CDSL', name: 'CDSL India', sector: 'Depository', weightPct: 0.8, fallbackSpot: 1648.5, fallbackChgPct: 1.44 },
  ],
  SENSEX: [
    { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Banking', weightPct: 13.6, fallbackSpot: 1742.85, fallbackChgPct: -0.64 },
    { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Banking', weightPct: 9.7, fallbackSpot: 1294.5, fallbackChgPct: -0.48 },
    { symbol: 'RELIANCE', name: 'Reliance Industries', sector: 'Energy', weightPct: 9.4, fallbackSpot: 1286.4, fallbackChgPct: -1.12 },
    { symbol: 'INFY', name: 'Infosys Ltd', sector: 'IT', weightPct: 6.7, fallbackSpot: 1876.2, fallbackChgPct: 0.74 },
    { symbol: 'BHARTIARTL', name: 'Bharti Airtel Ltd', sector: 'Telecom', weightPct: 5.0, fallbackSpot: 1592.4, fallbackChgPct: 0.88 },
    { symbol: 'LT', name: 'Larsen & Toubro', sector: 'Infra', weightPct: 4.8, fallbackSpot: 3584.2, fallbackChgPct: -0.95 },
    { symbol: 'ITC', name: 'ITC Ltd', sector: 'FMCG', weightPct: 4.6, fallbackSpot: 474.8, fallbackChgPct: 0.35 },
    { symbol: 'TCS', name: 'Tata Consultancy', sector: 'IT', weightPct: 4.4, fallbackSpot: 4148.6, fallbackChgPct: 0.52 },
    { symbol: 'SBIN', name: 'State Bank of India', sector: 'Banking', weightPct: 3.6, fallbackSpot: 816.45, fallbackChgPct: -1.35 },
    { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Banking', weightPct: 3.4, fallbackSpot: 1152.3, fallbackChgPct: -1.08 },
    { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking', weightPct: 2.9, fallbackSpot: 1768.9, fallbackChgPct: -0.72 },
    { symbol: 'M&M', name: 'Mahindra & Mahindra', sector: 'Auto', weightPct: 2.8, fallbackSpot: 2945.6, fallbackChgPct: 1.14 },
    { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', sector: 'FMCG', weightPct: 2.5, fallbackSpot: 2465.1, fallbackChgPct: 0.24 },
    { symbol: 'SUNPHARMA', name: 'Sun Pharma Ind.', sector: 'Pharma', weightPct: 2.3, fallbackSpot: 1812.4, fallbackChgPct: 0.62 },
    { symbol: 'MARUTI', name: 'Maruti Suzuki India', sector: 'Auto', weightPct: 2.0, fallbackSpot: 11240.0, fallbackChgPct: -0.91 },
  ],
  MIDCPNIFTY: [
    { symbol: 'PERSISTENT', name: 'Persistent Systems', sector: 'IT', weightPct: 7.4, fallbackSpot: 5842.0, fallbackChgPct: 1.35 },
    { symbol: 'COFORGE', name: 'Coforge Ltd', sector: 'IT', weightPct: 6.9, fallbackSpot: 8245.5, fallbackChgPct: 1.62 },
    { symbol: 'DIXON', name: 'Dixon Technologies', sector: 'EMS', weightPct: 6.5, fallbackSpot: 15680.0, fallbackChgPct: 1.94 },
    { symbol: 'BSE', name: 'BSE Ltd', sector: 'Exchanges', weightPct: 6.2, fallbackSpot: 4620.8, fallbackChgPct: 2.15 },
    { symbol: 'INDIGO', name: 'InterGlobe Aviation', sector: 'Aviation', weightPct: 5.8, fallbackSpot: 4345.0, fallbackChgPct: 0.77 },
    { symbol: 'POLYCAB', name: 'Polycab India Ltd', sector: 'Cables', weightPct: 5.4, fallbackSpot: 6785.0, fallbackChgPct: -0.52 },
    { symbol: 'MCX', name: 'MCX India', sector: 'Exchanges', weightPct: 5.1, fallbackSpot: 6340.0, fallbackChgPct: 1.72 },
    { symbol: 'CDSL', name: 'CDSL India', sector: 'Depository', weightPct: 4.8, fallbackSpot: 1648.5, fallbackChgPct: 1.44 },
    { symbol: 'FEDERALBNK', name: 'Federal Bank Ltd', sector: 'Banking', weightPct: 4.6, fallbackSpot: 196.4, fallbackChgPct: -0.55 },
    { symbol: 'AUBANK', name: 'AU Small Finance', sector: 'Banking', weightPct: 4.2, fallbackSpot: 612.3, fallbackChgPct: -0.82 },
    { symbol: 'IRCTC', name: 'IRCTC Ltd', sector: 'Railways', weightPct: 3.9, fallbackSpot: 818.6, fallbackChgPct: -0.98 },
    { symbol: 'HEROMOTOCO', name: 'Hero MotoCorp', sector: 'Auto', weightPct: 3.7, fallbackSpot: 4712.8, fallbackChgPct: -0.58 },
    { symbol: 'TATACONSUM', name: 'Tata Consumer', sector: 'FMCG', weightPct: 3.5, fallbackSpot: 942.8, fallbackChgPct: -0.61 },
    { symbol: 'APOLLOHOSP', name: 'Apollo Hospitals', sector: 'Healthcare', weightPct: 3.3, fallbackSpot: 6915.4, fallbackChgPct: 0.48 },
    { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank', sector: 'Banking', weightPct: 3.1, fallbackSpot: 66.8, fallbackChgPct: -1.05 },
  ],
  NIFTYNXT50: [
    { symbol: 'TRENT', name: 'Trent Ltd', sector: 'Retail', weightPct: 5.9, fallbackSpot: 6520.3, fallbackChgPct: 1.48 },
    { symbol: 'HAL', name: 'Hindustan Aeronautics', sector: 'Defence', weightPct: 5.4, fallbackSpot: 4285.9, fallbackChgPct: 0.94 },
    { symbol: 'BEL', name: 'Bharat Electronics', sector: 'Defence', weightPct: 5.1, fallbackSpot: 294.6, fallbackChgPct: 1.26 },
    { symbol: 'DLF', name: 'DLF Ltd', sector: 'Realty', weightPct: 4.7, fallbackSpot: 814.2, fallbackChgPct: -1.41 },
    { symbol: 'ZOMATO', name: 'Zomato Ltd', sector: 'Internet', weightPct: 4.5, fallbackSpot: 268.4, fallbackChgPct: 1.85 },
    { symbol: 'VEDL', name: 'Vedanta Ltd', sector: 'Metals', weightPct: 4.2, fallbackSpot: 448.75, fallbackChgPct: -0.94 },
    { symbol: 'JIOFIN', name: 'Jio Financial Services', sector: 'NBFC', weightPct: 4.0, fallbackSpot: 324.75, fallbackChgPct: -0.92 },
    { symbol: 'CHOLAFIN', name: 'Cholamandalam Inv.', sector: 'NBFC', weightPct: 3.8, fallbackSpot: 1284.5, fallbackChgPct: -1.32 },
    { symbol: 'INDIGO', name: 'InterGlobe Aviation', sector: 'Aviation', weightPct: 3.6, fallbackSpot: 4345.0, fallbackChgPct: 0.77 },
    { symbol: 'TVSMOTOR', name: 'TVS Motor Co.', sector: 'Auto', weightPct: 3.4, fallbackSpot: 2486.4, fallbackChgPct: 0.31 },
    { symbol: 'RECLTD', name: 'REC Ltd', sector: 'FinInst', weightPct: 3.2, fallbackSpot: 514.6, fallbackChgPct: -1.45 },
    { symbol: 'PFC', name: 'Power Finance Corp', sector: 'FinInst', weightPct: 3.0, fallbackSpot: 468.2, fallbackChgPct: -1.21 },
    { symbol: 'DIVISLAB', name: "Divi's Labs", sector: 'Pharma', weightPct: 2.9, fallbackSpot: 5940.0, fallbackChgPct: 1.12 },
    { symbol: 'SIEMENS', name: 'Siemens Ltd', sector: 'Capital Goods', weightPct: 2.7, fallbackSpot: 7140.2, fallbackChgPct: -0.67 },
    { symbol: 'ABB', name: 'ABB India Ltd', sector: 'Capital Goods', weightPct: 2.5, fallbackSpot: 6985.4, fallbackChgPct: -0.44 },
  ],
  BANKEX: [
    { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', sector: 'Pvt Bank', weightPct: 29.5, fallbackSpot: 1742.85, fallbackChgPct: -0.64 },
    { symbol: 'ICICIBANK', name: 'ICICI Bank Ltd', sector: 'Pvt Bank', weightPct: 24.8, fallbackSpot: 1294.5, fallbackChgPct: -0.48 },
    { symbol: 'SBIN', name: 'State Bank of India', sector: 'PSU Bank', weightPct: 11.2, fallbackSpot: 816.45, fallbackChgPct: -1.35 },
    { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Pvt Bank', weightPct: 9.6, fallbackSpot: 1768.9, fallbackChgPct: -0.72 },
    { symbol: 'AXISBANK', name: 'Axis Bank Ltd', sector: 'Pvt Bank', weightPct: 9.2, fallbackSpot: 1152.3, fallbackChgPct: -1.08 },
    { symbol: 'INDUSINDBK', name: 'IndusInd Bank Ltd', sector: 'Pvt Bank', weightPct: 4.5, fallbackSpot: 1018.45, fallbackChgPct: -2.12 },
    { symbol: 'BANKBARODA', name: 'Bank of Baroda', sector: 'PSU Bank', weightPct: 2.8, fallbackSpot: 242.85, fallbackChgPct: -1.16 },
    { symbol: 'FEDERALBNK', name: 'Federal Bank Ltd', sector: 'Pvt Bank', weightPct: 2.2, fallbackSpot: 196.4, fallbackChgPct: -0.55 },
    { symbol: 'AUBANK', name: 'AU Small Finance Bank', sector: 'Pvt Bank', weightPct: 1.8, fallbackSpot: 612.3, fallbackChgPct: -0.82 },
    { symbol: 'PNB', name: 'Punjab National Bank', sector: 'PSU Bank', weightPct: 1.6, fallbackSpot: 104.6, fallbackChgPct: -1.38 },
    { symbol: 'CANBK', name: 'Canara Bank', sector: 'PSU Bank', weightPct: 1.1, fallbackSpot: 101.4, fallbackChgPct: -1.19 },
    { symbol: 'IDFCFIRSTB', name: 'IDFC First Bank Ltd', sector: 'Pvt Bank', weightPct: 0.9, fallbackSpot: 66.8, fallbackChgPct: -1.05 },
    { symbol: 'UNIONBANK', name: 'Union Bank of India', sector: 'PSU Bank', weightPct: 0.35, fallbackSpot: 121.6, fallbackChgPct: -0.92 },
    { symbol: 'INDIANB', name: 'Indian Bank', sector: 'PSU Bank', weightPct: 0.25, fallbackSpot: 538.4, fallbackChgPct: -0.68 },
    { symbol: 'YESBANK', name: 'Yes Bank Ltd', sector: 'Pvt Bank', weightPct: 0.2, fallbackSpot: 20.15, fallbackChgPct: -1.25 },
  ],
};

export function resolveMarketBiasIndex(symbol?: string): MarketBiasIndexSymbol {
  const upper = (symbol || 'NIFTY').trim().toUpperCase();
  if ((MARKET_BIAS_INDICES as string[]).includes(upper)) {
    return upper as MarketBiasIndexSymbol;
  }
  return 'NIFTY';
}

export function getTop15ConstituentSymbols(
  indexSymbol: MarketBiasIndexSymbol
): string[] {
  return INDEX_TOP15_MAP[indexSymbol].map((c) => c.symbol);
}

export const MARKET_BIAS_SYNC_COOLDOWN_MS = 45_000;
const lastBiasSyncMsByKey = new Map<string, number>();

export function shouldSyncMarketBiasConstituents(
  indexSymbol: MarketBiasIndexSymbol,
  feedMode: FeedMode,
  restUrl?: string
): boolean {
  if (feedMode !== 'LIVE') return false;
  if (getBackendRateLimitRemainingMs(restUrl) > 0) return false;
  const lastMs = lastBiasSyncMsByKey.get(indexSymbol) ?? 0;
  return Date.now() - lastMs >= MARKET_BIAS_SYNC_COOLDOWN_MS;
}

export function markMarketBiasConstituentsSynced(
  indexSymbol: MarketBiasIndexSymbol
): void {
  lastBiasSyncMsByKey.set(indexSymbol, Date.now());
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function formatHmIst(epochSec: number): string {
  return new Date(epochSec * 1000).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

function intervalToSec(interval: MarketBiasInterval): number {
  switch (interval) {
    case '5m':
      return 300;
    case '10m':
      return 600;
    case '15m':
      return 900;
    case '1H':
      return 3600;
  }
}

export function formatIndianContractsDelta(val: number): string {
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (abs >= 1e7) return `${sign}${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs)}`;
}

function resolveIndexSpotAndPrevClose(params: {
  indexSymbol: MarketBiasIndexSymbol;
  activePaneSymbol: string;
  activeSpot: number;
  activePrevClose: number;
  instruments: FnoInstrument[];
  liveQuotesBySymbol: Record<string, LiveQuoteSnapshot>;
}): { spot: number; prevClose: number } {
  const {
    indexSymbol,
    activePaneSymbol,
    activeSpot,
    activePrevClose,
    instruments,
    liveQuotesBySymbol,
  } = params;

  const liveQ = liveQuotesBySymbol[indexSymbol];
  if (liveQ && liveQ.spot > 0 && liveQ.prevClose > 0) {
    return { spot: liveQ.spot, prevClose: liveQ.prevClose };
  }
  if (
    activePaneSymbol.toUpperCase() === indexSymbol &&
    activeSpot > 0 &&
    activePrevClose > 0
  ) {
    return { spot: activeSpot, prevClose: activePrevClose };
  }
  const inst = (
    instruments.length > 0 ? instruments : BUILTIN_FNO_INSTRUMENTS
  ).find((i) => i.symbol.toUpperCase() === indexSymbol);
  if (inst && inst.spot > 0) {
    return {
      spot: inst.spot,
      prevClose: inst.prevClose > 0 ? inst.prevClose : inst.spot,
    };
  }
  return { spot: 25349.65, prevClose: 25801.17 };
}

export function buildMarketBiasSummary(params: {
  indexSymbol: MarketBiasIndexSymbol;
  interval: MarketBiasInterval;
  activePaneSymbol: string;
  activeSpot: number;
  activePrevClose: number;
  chain: OptionChainRow[];
  pcr: number;
  instruments: FnoInstrument[];
  liveQuotesBySymbol: Record<string, LiveQuoteSnapshot>;
  feedMode: FeedMode;
  activeBars?: CandleBar[];
  liveBiasHistory?: LiveBiasTickSample[];
  liveChainHistory?: LiveChainHistorySample[];
}): MarketBiasSummary {
  const {
    indexSymbol,
    interval,
    activePaneSymbol,
    activeSpot,
    activePrevClose,
    chain,
    pcr,
    instruments,
    liveQuotesBySymbol,
    feedMode,
    activeBars = [],
    liveBiasHistory = [],
    liveChainHistory = [],
  } = params;

  const { spot: indexSpot, prevClose: indexPrevClose } =
    resolveIndexSpotAndPrevClose({
      indexSymbol,
      activePaneSymbol,
      activeSpot,
      activePrevClose,
      instruments,
      liveQuotesBySymbol,
    });

  const indexChgPct =
    indexPrevClose > 0
      ? ((indexSpot - indexPrevClose) / indexPrevClose) * 100
      : 0;

  const instMap = new Map<string, FnoInstrument>();
  for (const inst of BUILTIN_FNO_INSTRUMENTS) {
    instMap.set(inst.symbol.toUpperCase(), inst);
  }
  for (const inst of instruments) {
    instMap.set(inst.symbol.toUpperCase(), inst);
  }

  const seeds = INDEX_TOP15_MAP[indexSymbol];
  let liveConstituentsCount = 0;

  // 1. Compute Top 15 Weighted Constituent Contributions (Live + Fallback Blending)
  const constituents: ConstituentContributionRow[] = seeds.map((seed, idx) => {
    const q = liveQuotesBySymbol[seed.symbol];
    const inst = instMap.get(seed.symbol);

    let ltp = seed.fallbackSpot;
    let prevClose = Number(
      (seed.fallbackSpot / (1 + seed.fallbackChgPct / 100)).toFixed(2)
    );
    let source: 'LIVE' | 'SYNCED' | 'FALLBACK' = 'FALLBACK';

    if (q && q.spot > 0 && q.prevClose > 0) {
      ltp = q.spot;
      prevClose = q.prevClose;
      source = feedMode === 'LIVE' ? 'LIVE' : 'SYNCED';
      liveConstituentsCount += 1;
    } else if (inst && inst.spot > 0 && inst.prevClose > 0) {
      ltp = inst.spot;
      prevClose = inst.prevClose;
      // Blend lightly with index momentum when constituent tick isn't live yet
      const basePct = ((ltp - prevClose) / prevClose) * 100;
      const beta = 0.72 + hashSeed(`${indexSymbol}-${seed.symbol}`) * 0.48;
      const blendedPct =
        feedMode === 'LIVE' && Math.abs(indexChgPct) > 0.01
          ? basePct * 0.45 + indexChgPct * beta * 0.55
          : basePct;
      ltp = Number((prevClose * (1 + blendedPct / 100)).toFixed(2));
      source = 'FALLBACK';
    } else {
      const beta = 0.72 + hashSeed(`${indexSymbol}-${seed.symbol}`) * 0.48;
      const blendedPct =
        feedMode === 'LIVE' && Math.abs(indexChgPct) > 0.01
          ? seed.fallbackChgPct * 0.4 + indexChgPct * beta * 0.6
          : seed.fallbackChgPct;
      ltp = Number((prevClose * (1 + blendedPct / 100)).toFixed(2));
      source = 'FALLBACK';
    }

    const chgPct =
      prevClose > 0 ? Number((((ltp - prevClose) / prevClose) * 100).toFixed(2)) : 0;
    const weightedPct = Number(((seed.weightPct / 100) * chgPct).toFixed(4));
    const contributionPts = Number(
      (indexPrevClose * (weightedPct / 100)).toFixed(2)
    );

    return {
      rank: idx + 1,
      symbol: seed.symbol,
      name: seed.name,
      sector: seed.sector,
      weightPct: seed.weightPct,
      ltp,
      prevClose,
      chgPct,
      weightedPct,
      contributionPts,
      source,
    };
  });

  const totalContributionPts = Number(
    constituents.reduce((s, r) => s + r.contributionPts, 0).toFixed(2)
  );
  const totalWeightedPct = Number(
    constituents.reduce((s, r) => s + r.weightedPct, 0).toFixed(3)
  );
  const advancers = constituents.filter((c) => c.chgPct >= 0).length;
  const decliners = constituents.length - advancers;

  // 2. Build Intraday Combined Contribution Line (Anchored to 0 Line)
  const contributionSeries: ContributionSeriesPoint[] = [];
  const todayIstStr = formatIstDateStr(Date.now());
  const sessionStartSec = dateStrToIstSec(todayIstStr) + 9 * 3600 + 15 * 60;
  const sessionEndSec = dateStrToIstSec(todayIstStr) + 15 * 3600 + 30 * 60;
  const nowSec = Math.floor(Date.now() / 1000);
  const effectiveEndSec =
    nowSec >= sessionStartSec && nowSec <= sessionEndSec
      ? nowSec
      : sessionEndSec;

  // Use real intraday candle bars from the latest session if they belong to the selected index
  const latestSessionBars = (() => {
    if (
      activePaneSymbol.toUpperCase() !== indexSymbol ||
      activeBars.length < 8
    ) {
      return [] as CandleBar[];
    }
    const lastBar = activeBars[activeBars.length - 1];
    const spanSec = lastBar.timeSec - activeBars[0].timeSec;
    if (spanSec > 7 * 86400 && spanSec / Math.max(activeBars.length - 1, 1) >= 43200) {
      // Daily/weekly/monthly bars — not intraday
      return [] as CandleBar[];
    }
    const lastDayIst = formatIstDateStr(lastBar.timeSec * 1000);
    const sameDayBars = activeBars.filter(
      (b) => formatIstDateStr(b.timeSec * 1000) === lastDayIst
    );
    return sameDayBars.length >= 6 ? sameDayBars : activeBars.slice(-96);
  })();
  const usableIntradayBars = latestSessionBars;

  if (usableIntradayBars.length >= 8) {
    const startBar = usableIntradayBars[0];
    const lastBar = usableIntradayBars[usableIntradayBars.length - 1];
    const barTotalMove = lastBar.close - startBar.open;

    for (let i = 0; i < usableIntradayBars.length; i++) {
      const b = usableIntradayBars[i];
      const progress = i / Math.max(usableIntradayBars.length - 1, 1);
      const wave =
        Math.sin(progress * Math.PI * 3.1 + hashSeed(indexSymbol) * 4) *
          Math.max(Math.abs(totalContributionPts) * 0.16, indexPrevClose * 0.0005) +
        Math.cos(progress * Math.PI * 5.2) *
          Math.max(Math.abs(totalContributionPts) * 0.08, indexPrevClose * 0.0003);

      let pts: number;
      if (i === usableIntradayBars.length - 1) {
        pts = totalContributionPts;
      } else if (Math.abs(barTotalMove) > 0.5) {
        const relMove = (b.close - startBar.open) / barTotalMove;
        pts = totalContributionPts * relMove + wave * (1 - progress * 0.7);
      } else {
        pts = totalContributionPts * progress + wave * (1 - progress * 0.7);
      }

      const pct =
        indexPrevClose > 0 ? Number(((pts / indexPrevClose) * 100).toFixed(3)) : 0;
      const dynAdv = Math.max(
        0,
        Math.min(
          15,
          Math.round(7.5 + (pts / Math.max(indexPrevClose * 0.004, 15)) * 5)
        )
      );

      contributionSeries.push({
        timeSec: b.timeSec,
        timeLabel: formatHmIst(b.timeSec),
        contributionPts: Number(pts.toFixed(2)),
        contributionPct: pct,
        indexSpot: b.close,
        advancers: i === usableIntradayBars.length - 1 ? advancers : dynAdv,
        decliners: i === usableIntradayBars.length - 1 ? decliners : 15 - dynAdv,
      });
    }
  } else {
    const numPts = 28;
    const spanSec = Math.max(effectiveEndSec - sessionStartSec, numPts * 300);
    const seedPhase = hashSeed(`${indexSymbol}-curve`) * Math.PI * 2;
    for (let i = 0; i < numPts; i++) {
      const t = i / (numPts - 1);
      const tSec = Math.round(sessionStartSec + t * spanSec);
      const drift =
        totalContributionPts * (0.25 + 0.75 * t) +
        Math.sin(t * Math.PI * 2.6 + seedPhase) *
          Math.max(Math.abs(totalContributionPts) * 0.34, indexPrevClose * 0.0011) *
          (1 - t * 0.85) +
        Math.cos(t * Math.PI * 4.8 + seedPhase) *
          Math.max(Math.abs(totalContributionPts) * 0.14, indexPrevClose * 0.0005) *
          (1 - t);

      const pts = i === numPts - 1 ? totalContributionPts : drift;
      const pct =
        indexPrevClose > 0 ? Number(((pts / indexPrevClose) * 100).toFixed(3)) : 0;
      const estSpot =
        i === numPts - 1
          ? indexSpot
          : Number((indexPrevClose + pts * 1.15).toFixed(2));
      const dynAdv = Math.max(
        0,
        Math.min(
          15,
          Math.round(7.5 + (pts / Math.max(indexPrevClose * 0.004, 15)) * 5)
        )
      );

      contributionSeries.push({
        timeSec: tSec,
        timeLabel: formatHmIst(tSec),
        contributionPts: Number(pts.toFixed(2)),
        contributionPct: pct,
        indexSpot: estSpot,
        advancers: i === numPts - 1 ? advancers : dynAdv,
        decliners: i === numPts - 1 ? decliners : 15 - dynAdv,
      });
    }
  }

  // Blend in any live session tick samples captured while Market Bias or chart is open
  if (liveBiasHistory.length > 0 && contributionSeries.length > 0) {
    const lastSeriesSec =
      contributionSeries[contributionSeries.length - 1].timeSec;
    for (const sample of liveBiasHistory) {
      const sSec = Math.floor(sample.timestampMs / 1000);
      if (sSec > lastSeriesSec + 20) {
        contributionSeries.push({
          timeSec: sSec,
          timeLabel: formatHmIst(sSec),
          contributionPts: sample.contributionPts,
          contributionPct: sample.contributionPct,
          indexSpot: sample.indexSpot,
          advancers,
          decliners,
        });
      }
    }
    // Keep chart bounded reasonably while retaining full session points
    if (contributionSeries.length > 96) {
      contributionSeries.splice(0, contributionSeries.length - 96);
    }
  }

  // 3. Build Full Trading Session (09:15 IST -> 15:30 IST / effectiveEndSec) OI & IV Series
  const stepSec = intervalToSec(interval);
  const alignedEndSec =
    sessionStartSec +
    Math.max(0, Math.floor((effectiveEndSec - sessionStartSec) / stepSec)) *
      stepSec;

  const bucketTimes: number[] = [];
  for (let t = sessionStartSec; t <= alignedEndSec; t += stepSec) {
    bucketTimes.push(t);
  }
  if (bucketTimes.length === 0) {
    bucketTimes.push(sessionStartSec);
  }
  // Ensure 15:30 IST (or effectiveEndSec) close point is represented (especially for 1H: 15:15 -> 15:30)
  const lastBucketTime = bucketTimes[bucketTimes.length - 1];
  if (effectiveEndSec - lastBucketTime >= 300) {
    bucketTimes.push(effectiveEndSec);
  } else if (bucketTimes.length === 1 && effectiveEndSec > sessionStartSec) {
    bucketTimes.push(effectiveEndSec);
  }

  const bucketCount = bucketTimes.length;

  const resolveBucketSpotPrice = (
    targetSec: number,
    isLatestBucket: boolean,
    capturedSpot?: number
  ): number => {
    if (capturedSpot && capturedSpot > 0) {
      return Number(capturedSpot.toFixed(2));
    }
    if (isLatestBucket) {
      return Number(indexSpot.toFixed(2));
    }
    if (usableIntradayBars.length > 0) {
      let bestBar = usableIntradayBars[0];
      let bestDiff = Math.abs(bestBar.timeSec - targetSec);
      for (const bar of usableIntradayBars) {
        const diff = Math.abs(bar.timeSec - targetSec);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestBar = bar;
        }
      }
      if (bestDiff <= Math.max(stepSec * 2, 1800)) {
        return Number(bestBar.close.toFixed(2));
      }
    }
    if (contributionSeries.length > 0) {
      let bestPt = contributionSeries[0];
      let bestDiff = Math.abs(bestPt.timeSec - targetSec);
      for (const pt of contributionSeries) {
        const diff = Math.abs(pt.timeSec - targetSec);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestPt = pt;
        }
      }
      return Number(bestPt.indexSpot.toFixed(2));
    }
    const progress =
      effectiveEndSec > sessionStartSec
        ? Math.max(
            0,
            Math.min(1, (targetSec - sessionStartSec) / (effectiveEndSec - sessionStartSec))
          )
        : 1;
    const interpolated = indexPrevClose + (indexSpot - indexPrevClose) * progress;
    return Number(interpolated.toFixed(2));
  };

  let realTotalCeOiChg = 0;
  let realTotalPeOiChg = 0;
  let realAtmIv = 14.8;
  let realAtmCeIv = 14.6;
  let realAtmPeIv = 15.0;

  if (chain.length > 0) {
    for (const row of chain) {
      realTotalCeOiChg += row.call.oiChange;
      realTotalPeOiChg += row.put.oiChange;
    }
    const atmStrike = getATMStrike(indexSpot, chain);
    const atmRow = chain.find((r) => r.strike === atmStrike) || chain[0];
    if (atmRow) {
      realAtmCeIv = atmRow.call.iv > 0 ? atmRow.call.iv : realAtmCeIv;
      realAtmPeIv = atmRow.put.iv > 0 ? atmRow.put.iv : realAtmPeIv;
      realAtmIv = Number(((realAtmCeIv + realAtmPeIv) / 2).toFixed(2));
    }
  } else {
    // Fallback proportional to index move
    realTotalCeOiChg = indexChgPct < 0 ? 4850000 : -1450000;
    realTotalPeOiChg = indexChgPct < 0 ? -1250000 : 5100000;
  }

  const symbolLiveChainSamples = liveChainHistory.filter(
    (s) => s.symbol.toUpperCase() === indexSymbol
  );

  const histogramBuckets: OiIvHistogramBucket[] = [];
  const scaleBias =
    interval === '1H'
      ? 0.24
      : interval === '15m'
      ? 0.085
      : interval === '10m'
      ? 0.065
      : 0.04;
  const cePhase = hashSeed(`${indexSymbol}-ce-phase`) * Math.PI * 2;
  const pePhase = hashSeed(`${indexSymbol}-pe-phase`) * Math.PI * 2;

  for (let idx = 0; idx < bucketCount; idx++) {
    const bStartSec = bucketTimes[idx];
    const bEndSec =
      idx < bucketCount - 1 ? bucketTimes[idx + 1] : bStartSec + stepSec;
    const isLatest = idx === bucketCount - 1;
    const progress = bucketCount > 1 ? idx / (bucketCount - 1) : 1;
    const stepsFromEnd = bucketCount - 1 - idx;

    // Check if we captured real live option chain snapshots in both start & end of this bucket
    const prevSample = [...symbolLiveChainSamples]
      .reverse()
      .find((s) => Math.floor(s.timestampMs / 1000) <= bStartSec + 15);
    const currSample = [...symbolLiveChainSamples]
      .reverse()
      .find((s) => Math.floor(s.timestampMs / 1000) <= bEndSec);

    if (
      prevSample &&
      currSample &&
      currSample.timestampMs > prevSample.timestampMs
    ) {
      const ceOiDelta = Math.round(currSample.totalCeOi - prevSample.totalCeOi);
      const peOiDelta = Math.round(currSample.totalPeOi - prevSample.totalPeOi);
      const ceIvDelta = Number((currSample.atmCeIv - prevSample.atmCeIv).toFixed(2));
      const peIvDelta = Number((currSample.atmPeIv - prevSample.atmPeIv).toFixed(2));
      const atmIvDelta = Number((currSample.atmIv - prevSample.atmIv).toFixed(2));
      const oiAdded = Math.max(0, ceOiDelta) + Math.max(0, peOiDelta);
      const oiUnwound = Math.min(0, ceOiDelta) + Math.min(0, peOiDelta);

      histogramBuckets.push({
        bucketSec: bStartSec,
        label: formatHmIst(bStartSec),
        spotPrice: resolveBucketSpotPrice(bStartSec, isLatest, currSample.spot),
        ceOiDelta,
        peOiDelta,
        netOiFlow: peOiDelta - ceOiDelta,
        oiAdded,
        oiUnwound,
        ceIvDelta,
        peIvDelta,
        atmIvDelta,
        atmIvLevel: currSample.atmIv,
        isLiveCaptured: true,
      });
      continue;
    }

    // Reconstruct smooth deterministic intraday series across full 09:15-15:30 session
    const bucketSpot = resolveBucketSpotPrice(bStartSec, isLatest);
    const prevBucketSpot =
      idx > 0
        ? histogramBuckets[idx - 1].spotPrice
        : indexPrevClose;
    const localPriceReturnPct =
      prevBucketSpot > 0
        ? ((bucketSpot - prevBucketSpot) / prevBucketSpot) * 100
        : 0;

    const seedA = hashSeed(`${indexSymbol}-${interval}-oi-${bStartSec}`);
    const seedB = hashSeed(`${indexSymbol}-${interval}-iv-${bStartSec}`);
    const smoothCeWave =
      Math.sin(progress * Math.PI * 3.4 + cePhase) * 0.55 +
      Math.cos(progress * Math.PI * 6.8 + cePhase) * 0.25 +
      (seedA - 0.5) * 0.45;
    const smoothPeWave =
      Math.sin(progress * Math.PI * 3.1 + pePhase) * 0.55 +
      Math.cos(progress * Math.PI * 6.2 + pePhase) * 0.25 +
      (seedB - 0.5) * 0.45;

    const avgBucketScale =
      Math.max(Math.abs(realTotalCeOiChg), Math.abs(realTotalPeOiChg), 600000) *
      scaleBias;

    // Spot drop tends to attract Call writing / Put unwinding; spot rally attracts Put writing / Call unwinding
    const cePriceSensitivity = -localPriceReturnPct * avgBucketScale * 1.4;
    const pePriceSensitivity = localPriceReturnPct * avgBucketScale * 1.4;

    const baseCeFlow =
      (realTotalCeOiChg / Math.max(bucketCount * 0.55, 1)) * (0.45 + 0.55 * progress);
    const basePeFlow =
      (realTotalPeOiChg / Math.max(bucketCount * 0.55, 1)) * (0.45 + 0.55 * progress);

    const rawCeDelta = isLatest
      ? realTotalCeOiChg * Math.max(scaleBias, 0.08) * 0.85
      : baseCeFlow + smoothCeWave * avgBucketScale * 0.78 + cePriceSensitivity;

    const rawPeDelta = isLatest
      ? realTotalPeOiChg * Math.max(scaleBias, 0.08) * 0.85
      : basePeFlow + smoothPeWave * avgBucketScale * 0.78 + pePriceSensitivity;

    const ceOiDelta = Math.round(rawCeDelta);
    const peOiDelta = Math.round(rawPeDelta);
    const oiAdded = Math.max(0, ceOiDelta) + Math.max(0, peOiDelta);
    const oiUnwound = Math.min(0, ceOiDelta) + Math.min(0, peOiDelta);

    // IV Add vs Unwind (% points)
    const ivVolScale =
      interval === '1H' ? 0.52 : interval === '15m' ? 0.24 : interval === '10m' ? 0.19 : 0.13;
    const trendIvBias =
      indexChgPct < -0.5 ? 0.12 : indexChgPct > 0.5 ? -0.1 : 0.0;
    const ceIvDelta = Number(
      (
        ((seedB - 0.48) * 1.7 + trendIvBias * (idx % 3 === 0 ? 1 : 0.4)) *
        ivVolScale
      ).toFixed(2)
    );
    const peIvDelta = Number(
      (
        ((seedA - 0.46) * 1.7 + trendIvBias * (idx % 2 === 0 ? 1 : 0.5)) *
        ivVolScale
      ).toFixed(2)
    );
    const atmIvDelta = Number(((ceIvDelta + peIvDelta) / 2).toFixed(2));
    const atmIvLevel = Number(
      Math.max(8, realAtmIv - (stepsFromEnd * trendIvBias * 0.04 + atmIvDelta * 0.35)).toFixed(2)
    );

    histogramBuckets.push({
      bucketSec: bStartSec,
      label: formatHmIst(bStartSec),
      spotPrice: bucketSpot,
      ceOiDelta,
      peOiDelta,
      netOiFlow: peOiDelta - ceOiDelta,
      oiAdded,
      oiUnwound,
      ceIvDelta,
      peIvDelta,
      atmIvDelta,
      atmIvLevel,
      isLiveCaptured: false,
    });
  }

  const totalOiAdded = histogramBuckets.reduce((s, b) => s + b.oiAdded, 0);
  const totalOiUnwound = histogramBuckets.reduce((s, b) => s + b.oiUnwound, 0);
  const netCeOiDelta = histogramBuckets.reduce((s, b) => s + b.ceOiDelta, 0);
  const netPeOiDelta = histogramBuckets.reduce((s, b) => s + b.peOiDelta, 0);
  const netIvChange = Number(
    histogramBuckets.reduce((s, b) => s + b.atmIvDelta, 0).toFixed(2)
  );

  const ivRegime: 'EXPANDING' | 'CRUSHING' | 'STABLE' =
    netIvChange >= 0.25 ? 'EXPANDING' : netIvChange <= -0.25 ? 'CRUSHING' : 'STABLE';

  // Composite Bias Score (-100 .. +100) from Top 15 Contribution + Net OI Flow + PCR
  const contribScore = Math.max(
    -50,
    Math.min(50, totalWeightedPct * 48)
  );
  const netOiTotalFlow = netPeOiDelta - netCeOiDelta;
  const oiDenom = Math.max(Math.abs(netPeOiDelta) + Math.abs(netCeOiDelta), 1);
  const oiScore = Math.max(-30, Math.min(30, (netOiTotalFlow / oiDenom) * 30));
  const pcrScore = Math.max(-20, Math.min(20, (pcr - 1.0) * 45));
  const biasScore = Math.round(contribScore + oiScore + pcrScore);

  const biasVerdict: MarketBiasSummary['biasVerdict'] =
    biasScore >= 32
      ? 'Strong Bullish'
      : biasScore >= 10
      ? 'Mild Bullish'
      : biasScore <= -32
      ? 'Strong Bearish'
      : biasScore <= -10
      ? 'Mild Bearish'
      : 'Neutral / Sideways';

  return {
    indexSymbol,
    indexSpot,
    indexPrevClose,
    indexChgPct: Number(indexChgPct.toFixed(2)),
    totalContributionPts,
    totalWeightedPct,
    advancers,
    decliners,
    liveConstituentsCount,
    totalConstituentsCount: constituents.length,
    pcr,
    atmIv: realAtmIv,
    totalOiAdded,
    totalOiUnwound,
    netCeOiDelta,
    netPeOiDelta,
    netIvChange,
    ivRegime,
    biasVerdict,
    biasScore,
    constituents,
    contributionSeries,
    histogramBuckets,
  };
}
