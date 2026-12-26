import {
  ExpiryOption,
  OptionChainRow,
  PayoffChartPoint,
  StrategyLeg,
  StrategyMetrics,
  StrategyPresetKey,
} from '../types/options';
import {
  MINUTES_PER_DAY,
  VolatilityContext,
  blackScholesFromMinutes,
  blackScholesRawFromMinutes,
  normCDF,
  resolveTimeAdjustedIv,
} from './blackScholes';
import { getBuiltinInstrument } from '../data/fnoInstruments';

export const DEFAULT_LOT_SIZE = 65;

export const INDEX_LOT_SIZES: Record<string, number> = {
  NIFTY: 65,
  BANKNIFTY: 30,
  FINNIFTY: 65,
  MIDCPNIFTY: 120,
  NIFTYNXT50: 25,
  SENSEX: 20,
  BANKEX: 30,
};

export const NIFTY_LOT_SIZE = INDEX_LOT_SIZES.NIFTY;

export function getLotSize(symbol?: string): number {
  if (!symbol || !symbol.trim()) return DEFAULT_LOT_SIZE;
  const key = symbol.trim().toUpperCase();
  if (key === 'NIFTY' || key === 'NIFTY50' || key === 'NIFTY 50') {
    return DEFAULT_LOT_SIZE;
  }
  const mapped = INDEX_LOT_SIZES[key];
  if (mapped && mapped > 0) return mapped;
  const builtin = getBuiltinInstrument(key);
  return builtin && builtin.lotSize > 0 ? builtin.lotSize : DEFAULT_LOT_SIZE;
}

function normalizeZero(val: number): number {
  if (!Number.isFinite(val) || Math.abs(val) < 0.005) return 0;
  return Number(val.toFixed(2));
}

export function calculatePCR(chain: OptionChainRow[]): number {
  let totalCallOI = 0;
  let totalPutOI = 0;
  for (const row of chain) {
    const cOi = Number.isFinite(row.call.oi) && row.call.oi > 0 ? row.call.oi : 0;
    const pOi = Number.isFinite(row.put.oi) && row.put.oi > 0 ? row.put.oi : 0;
    totalCallOI += cOi;
    totalPutOI += pOi;
  }
  if (totalCallOI <= 0) return 0;
  const ratio = totalPutOI / totalCallOI;
  if (!Number.isFinite(ratio) || ratio < 0) return 0;
  return Number(Math.min(ratio, 25).toFixed(2));
}

export function calculateMaxPain(chain: OptionChainRow[]): number {
  if (chain.length === 0) return 0;
  let minPayout = Infinity;
  let maxPainStrike = chain[Math.floor(chain.length / 2)].strike;

  for (const candidate of chain) {
    const expirySpot = candidate.strike;
    let totalPayout = 0;
    for (const row of chain) {
      if (expirySpot > row.strike) {
        totalPayout += row.call.oi * (expirySpot - row.strike);
      } else if (expirySpot < row.strike) {
        totalPayout += row.put.oi * (row.strike - expirySpot);
      }
    }
    if (totalPayout < minPayout) {
      minPayout = totalPayout;
      maxPainStrike = expirySpot;
    }
  }
  return maxPainStrike;
}

export function getATMStrike(spot: number, chain: OptionChainRow[]): number {
  if (chain.length === 0) return Math.round(spot / 50) * 50;
  let closest = chain[0].strike;
  let minDiff = Math.abs(spot - closest);
  for (const row of chain) {
    const diff = Math.abs(spot - row.strike);
    if (diff < minDiff) {
      minDiff = diff;
      closest = row.strike;
    }
  }
  return closest;
}

export const IST_OFFSET_MS = 330 * 60 * 1000;
export const MARKET_OPEN_MINUTES_IST = 9 * 60 + 15; // 09:15 AM IST
export const MARKET_CLOSE_MINUTES_IST = 15 * 60 + 30; // 03:30 PM IST

export interface IstComponents {
  isoDate: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
  minutesOfDay: number;
}

export function floorToMinuteMs(epochMs: number): number {
  return Math.floor(epochMs / 60_000) * 60_000;
}

export function getIstComponents(epochMs: number): IstComponents {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const weekday = shifted.getUTCDay();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return {
    isoDate,
    year,
    month,
    day,
    hour,
    minute,
    weekday,
    minutesOfDay: hour * 60 + minute,
  };
}

export function istDateTimeToEpochMs(
  isoDate: string,
  hourIst: number,
  minuteIst: number
): number {
  const parts = isoDate.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return Date.now();
  }
  const [year, month, day] = parts;
  return Date.UTC(year, month - 1, day, hourIst, minuteIst, 0, 0) - IST_OFFSET_MS;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return isoDate;
  }
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d + Math.round(days)));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatIstTime12h(hourIst: number, minuteIst: number): string {
  const period = hourIst >= 12 ? 'PM' : 'AM';
  const h12 = hourIst % 12 === 0 ? 12 : hourIst % 12;
  return `${String(h12).padStart(2, '0')}:${String(minuteIst).padStart(2, '0')} ${period}`;
}

export function formatIstDateTimeSummary(epochMs: number): string {
  const ist = getIstComponents(epochMs);
  const wd = SHORT_WEEKDAYS[ist.weekday] ?? '';
  const mon = SHORT_MONTHS[ist.month - 1] ?? '';
  return `${wd}, ${ist.day} ${mon} ${formatIstTime12h(ist.hour, ist.minute)}`;
}

export function formatDurationRemaining(minutesRemaining: number): string {
  const totalMins = Math.max(0, Math.round(minutesRemaining));
  if (totalMins <= 0) return 'At expiry';
  const days = Math.floor(totalMins / MINUTES_PER_DAY);
  const remAfterDays = totalMins % MINUTES_PER_DAY;
  const hours = Math.floor(remAfterDays / 60);
  const mins = remAfterDays % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return `${parts.join(' ')} to expiry`;
}

function getLegDte(
  leg: StrategyLeg,
  defaultDte: number,
  expiries?: ExpiryOption[]
): number {
  if (!expiries || expiries.length === 0) return Math.max(defaultDte, 0);
  const match = expiries.find(
    (e) => e.id === leg.expiry || e.shortLabel === leg.expiry
  );
  return Math.max(match ? match.daysToExpiry : defaultDte, 0);
}

export function resolveLegExpiryTimestampMs(
  leg: StrategyLeg,
  defaultDte: number,
  expiries?: ExpiryOption[],
  nowTimestampMs: number = Date.now()
): number {
  const match = expiries?.find(
    (e) => e.id === leg.expiry || e.shortLabel === leg.expiry
  );
  const candidateId = match?.id ?? leg.expiry;
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidateId)) {
    return istDateTimeToEpochMs(candidateId, 15, 30);
  }
  const nowIst = getIstComponents(nowTimestampMs);
  const dte = Math.max(match ? match.daysToExpiry : defaultDte, 0);
  const targetIso = addDaysToIsoDate(nowIst.isoDate, dte);
  return istDateTimeToEpochMs(targetIso, 15, 30);
}

export function resolveNearestExpiryTimestampMs(
  legs: StrategyLeg[],
  fallbackExpiry: ExpiryOption,
  expiries?: ExpiryOption[],
  nowTimestampMs: number = Date.now()
): number {
  const activeLegs = legs.filter((l) => l.enabled);
  if (activeLegs.length > 0) {
    let minExpiryMs = Infinity;
    for (const leg of activeLegs) {
      const expMs = resolveLegExpiryTimestampMs(
        leg,
        fallbackExpiry.daysToExpiry,
        expiries,
        nowTimestampMs
      );
      if (expMs < minExpiryMs) minExpiryMs = expMs;
    }
    if (Number.isFinite(minExpiryMs)) return minExpiryMs;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(fallbackExpiry.id)) {
    return istDateTimeToEpochMs(fallbackExpiry.id, 15, 30);
  }
  const nowIst = getIstComponents(nowTimestampMs);
  const targetIso = addDaysToIsoDate(
    nowIst.isoDate,
    Math.max(fallbackExpiry.daysToExpiry, 0)
  );
  return istDateTimeToEpochMs(targetIso, 15, 30);
}

export function computeLegExpiryPnl(spot: number, leg: StrategyLeg): number {
  const qty = Math.max(0, leg.lots) * getLotSize(leg.symbol);
  const entry = Number.isFinite(leg.entryPrice) ? leg.entryPrice : 0;
  const intrinsic =
    leg.type === 'CE'
      ? Math.max(0, spot - leg.strike)
      : Math.max(0, leg.strike - spot);

  const perUnitPnl =
    leg.side === 'BUY' ? intrinsic - entry : entry - intrinsic;
  return perUnitPnl * qty;
}

export function computeExpiryPnlAtSpot(spot: number, legs: StrategyLeg[]): number {
  let total = 0;
  for (const leg of legs) {
    if (!leg.enabled) continue;
    total += computeLegExpiryPnl(spot, leg);
  }
  return normalizeZero(total);
}

function hasMultipleExpiries(
  activeLegs: StrategyLeg[],
  defaultDte: number,
  expiries?: ExpiryOption[],
  nowTimestampMs: number = Date.now()
): boolean {
  if (activeLegs.length <= 1) return false;
  const uniqueKeys = new Set<string>();
  for (const leg of activeLegs) {
    const match = expiries?.find(
      (e) => e.id === leg.expiry || e.shortLabel === leg.expiry
    );
    const hasExactIso = /^\d{4}-\d{2}-\d{2}$/.test(leg.expiry);
    if (match || hasExactIso) {
      const resolvedMs = resolveLegExpiryTimestampMs(
        leg,
        defaultDte,
        expiries,
        nowTimestampMs
      );
      uniqueKeys.add(
        Number.isFinite(resolvedMs)
          ? String(resolvedMs)
          : (leg.expiry || '').trim()
      );
    } else {
      uniqueKeys.add((leg.expiry || '').trim());
    }
  }
  return uniqueKeys.size > 1;
}

function buildFallbackExpiry(
  defaultDte: number,
  expiries?: ExpiryOption[]
): ExpiryOption {
  if (expiries && expiries.length > 0) {
    return (
      expiries.find((e) => e.daysToExpiry === defaultDte) ?? expiries[0]
    );
  }
  return {
    id: '',
    label: '',
    shortLabel: '',
    daysToExpiry: Math.max(defaultDte, 0),
    isMonthly: false,
    ivMultiplier: 1,
  };
}

function extractVolContextFromChain(chain: OptionChainRow[]): VolatilityContext {
  if (chain.length === 0) return {};
  const rowWithVix = chain.find(
    (r) =>
      typeof (r as OptionChainRow & { indiaVix?: number }).indiaVix === 'number' &&
      Number.isFinite((r as OptionChainRow & { indiaVix?: number }).indiaVix)
  ) as (OptionChainRow & { indiaVix?: number; ivp?: number }) | undefined;

  const ivs = chain
    .flatMap((r) => [r.call?.iv, r.put?.iv])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 1);

  let derivedIvp = rowWithVix?.ivp;
  if (derivedIvp === undefined && ivs.length >= 4) {
    const sorted = [...ivs].sort((a, b) => a - b);
    const mid = sorted[Math.floor(sorted.length / 2)];
    derivedIvp = Math.min(100, Math.max(0, ((mid - 10) / 20) * 100));
  }

  return {
    indiaVix: rowWithVix?.indiaVix,
    ivp: derivedIvp,
  };
}

function createExpiryPnlEvaluator(
  activeLegs: StrategyLeg[],
  chain: OptionChainRow[],
  defaultDte: number,
  expiries: ExpiryOption[] | undefined,
  referenceSpot: number,
  nowMs: number,
  volContext?: VolatilityContext
): {
  isCalendar: boolean;
  nearestExpiryMs: number;
  evaluate: (s: number) => number;
} {
  const isCalendar = hasMultipleExpiries(activeLegs, defaultDte, expiries, nowMs);
  const fallbackExpiry = buildFallbackExpiry(defaultDte, expiries);
  const nearestExpiryMs = resolveNearestExpiryTimestampMs(
    activeLegs,
    fallbackExpiry,
    expiries,
    nowMs
  );
  const effectiveVol = volContext ?? extractVolContextFromChain(chain);
  const effectiveVolForExpiry: VolatilityContext = {
    ...effectiveVol,
    ivp: 50,
  };
  const evaluate = isCalendar
    ? (s: number) =>
      computeTargetPnlAtSpot(
        s,
        activeLegs,
        chain,
        0,
        defaultDte,
        0,
        expiries,
        referenceSpot,
        nearestExpiryMs,
        nowMs,
        undefined,
        effectiveVolForExpiry
      )
    : (s: number) => computeExpiryPnlAtSpot(s, activeLegs);


  return { isCalendar, nearestExpiryMs, evaluate };
}

function solveImpliedVolatilityMinutes(
  spot: number,
  strike: number,
  minutesToExpiry: number,
  type: 'CE' | 'PE',
  marketPrice: number,
  fallbackIv: number
): { iv: number; calibratedDirectly: boolean } {
  const safeFallback =
    Number.isFinite(fallbackIv) && fallbackIv > 1 ? fallbackIv : 14.0;
  if (spot <= 0 || strike <= 0 || minutesToExpiry <= 0 || marketPrice <= 0.05) {
    return { iv: safeFallback, calibratedDirectly: false };
  }

  const minFloorPrice = blackScholesRawFromMinutes(
    spot,
    strike,
    minutesToExpiry,
    0.5,
    type,
    0
  ).price;
  if (marketPrice <= minFloorPrice + 0.05) {
    return { iv: safeFallback, calibratedDirectly: false };
  }

  let low = 0.5;
  let high = 250;
  const maxCeilPrice = blackScholesRawFromMinutes(
    spot,
    strike,
    minutesToExpiry,
    high,
    type,
    0
  ).price;
  if (marketPrice >= maxCeilPrice) {
    return { iv: high, calibratedDirectly: false };
  }

  for (let i = 0; i < 28; i++) {
    const mid = (low + high) / 2;
    const price = blackScholesRawFromMinutes(
      spot,
      strike,
      minutesToExpiry,
      mid,
      type,
      0
    ).price;
    if (price < marketPrice) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return { iv: (low + high) / 2, calibratedDirectly: true };
}

export function computeTargetPnlAtSpot(
  spot: number,
  legs: StrategyLeg[],
  chain: OptionChainRow[],
  daysPassed: number,
  defaultDte: number,
  ivShiftPercent: number,
  expiries?: ExpiryOption[],
  referenceSpot?: number,
  targetTimestampMs?: number,
  nowTimestampMs?: number,
  strikeIvDeltaMap?: Record<string, number>,
  volContext?: VolatilityContext
): number {
  let total = 0;
  const rowMap = new Map<number, OptionChainRow>();
  for (const r of chain) rowMap.set(r.strike, r);

  const refSpot =
    referenceSpot !== undefined && referenceSpot > 0 ? referenceSpot : spot;
  const effectiveNowMs = nowTimestampMs ?? Date.now();
  const effectiveVol = volContext ?? extractVolContextFromChain(chain);

  for (const leg of legs) {
    if (!leg.enabled) continue;
    const qty = Math.max(0, leg.lots) * getLotSize(leg.symbol);
    const entry = Number.isFinite(leg.entryPrice) ? leg.entryPrice : 0;
    const row = rowMap.get(leg.strike);
    const liveQuote = row
      ? leg.type === 'CE'
        ? row.call
        : row.put
      : undefined;
    const rawIV = liveQuote?.iv ?? 14.0;
    const baseIV = Number.isFinite(rawIV) && rawIV > 1 ? rawIV : 14.0;
    const liveLtp =
      liveQuote && Number.isFinite(liveQuote.ltp) && liveQuote.ltp > 0
        ? liveQuote.ltp
        : 0;

    let totalMinutesToExpiry: number;
    let remainingMinutes: number;

    if (targetTimestampMs !== undefined && Number.isFinite(targetTimestampMs)) {
      const legExpiryMs = resolveLegExpiryTimestampMs(
        leg,
        defaultDte,
        expiries,
        effectiveNowMs
      );
      totalMinutesToExpiry = Math.max(
        (legExpiryMs - effectiveNowMs) / 60_000,
        0
      );
      remainingMinutes = Math.max(
        (legExpiryMs - targetTimestampMs) / 60_000,
        0
      );
    } else {
      const legDte = getLegDte(leg, defaultDte, expiries);
      const remainingDte = Math.max(legDte - Math.max(daysPassed, 0), 0);
      totalMinutesToExpiry = legDte * MINUTES_PER_DAY;
      remainingMinutes = remainingDte * MINUTES_PER_DAY;
    }

    if (remainingMinutes <= 0) {
      total += computeLegExpiryPnl(spot, leg);
      continue;
    }

    let calibratedIV = baseIV;
    let residualOffset = 0;

    if (liveLtp > 0 && totalMinutesToExpiry > 0 && refSpot > 0) {
      const solved = solveImpliedVolatilityMinutes(
        refSpot,
        leg.strike,
        totalMinutesToExpiry,
        leg.type,
        liveLtp,
        baseIV
      );
      calibratedIV = solved.iv;
      if (!solved.calibratedDirectly) {
        const bsAtRef = blackScholesRawFromMinutes(
          refSpot,
          leg.strike,
          totalMinutesToExpiry,
          calibratedIV,
          leg.type,
          0
        ).price;
        const timeWeight = Math.min(remainingMinutes / totalMinutesToExpiry, 1);
        const dist = (spot - refSpot) / Math.max(refSpot * 0.04, 1);
        residualOffset =
          (liveLtp - bsAtRef) * timeWeight * Math.exp(-dist * dist);
      }
    }

    const strikeKey = `${leg.expiry}::${leg.strike}`;
    const perStrikeDelta = strikeIvDeltaMap?.[strikeKey] ?? 0;
    const effectiveIV = resolveTimeAdjustedIv({
      baseIvPercent: calibratedIV,
      minutesRemaining: remainingMinutes,
      ivShiftPercent,
      strikeIvDelta: perStrikeDelta,
      volContext: effectiveVol,
    });

    const bsTarget = blackScholesRawFromMinutes(
      spot,
      leg.strike,
      remainingMinutes,
      effectiveIV,
      leg.type,
      remainingMinutes >= 0.5 * MINUTES_PER_DAY ? 0.05 : 0
    ).price;
    const optionPrice = Math.max(0, bsTarget + residualOffset);

    const perUnitPnl =
      leg.side === 'BUY' ? optionPrice - entry : entry - optionPrice;
    total += perUnitPnl * qty;
  }

  return normalizeZero(total);
}

function calculateProbabilityOfProfit(
  activeLegs: StrategyLeg[],
  breakevens: number[],
  spot: number,
  daysToExpiry: number,
  atmIvPercent: number,
  pnlAtSpot?: (s: number) => number
): number {
  if (activeLegs.length === 0 || spot <= 0) return 0;

  const evalPnl =
    pnlAtSpot ?? ((s: number) => computeExpiryPnlAtSpot(s, activeLegs));

  const T = Math.max(daysToExpiry, 0.25) / 365;
  const sigma = Math.max(atmIvPercent / 100, 0.05);
  const r = 0.065;
  const q = 0.012;
  const drift = (r - q - 0.5 * sigma * sigma) * T;
  const volSqrtT = sigma * Math.sqrt(T);

  const cdfAtSpot = (level: number): number => {
    if (level <= 0) return 0;
    if (!Number.isFinite(level)) return 1;
    const z = (Math.log(level / spot) - drift) / volSqrtT;
    return normCDF(z);
  };

  const boundaries = [0, ...breakevens.filter((b) => b > 0), Infinity];
  let totalProb = 0;

  for (let i = 0; i < boundaries.length - 1; i++) {
    const low = boundaries[i];
    const high = boundaries[i + 1];
    const sampleSpot =
      high === Infinity
        ? Math.max(low + 250, spot * 1.25)
        : (low + high) / 2;

    if (evalPnl(sampleSpot) > 0) {
      totalProb += cdfAtSpot(high) - cdfAtSpot(low);
    }
  }

  return Number(Math.max(0, Math.min(100, totalProb * 100)).toFixed(1));
}

export function estimateStrategyMargin(
  activeLegs: StrategyLeg[],
  spot: number,
  netPremium: number,
  maxLoss: number | 'UNLIMITED'
): number {
  if (activeLegs.length === 0) return 0;

  const hasShort = activeLegs.some((l) => l.side === 'SELL');
  if (!hasShort) {
    return Math.max(0, Number(netPremium.toFixed(2)));
  }

  let shortLots = 0;
  let longLots = 0;
  let shortNotional = 0;

  for (const leg of activeLegs) {
    const lotSize = getLotSize(leg.symbol);
    if (leg.side === 'SELL') {
      shortLots += leg.lots;
      shortNotional += Math.max(spot, leg.strike) * leg.lots * lotSize;
    } else {
      longLots += leg.lots;
    }
  }

  const avgNakedMarginPerLot =
    shortLots > 0 ? Math.round((shortNotional / shortLots) * 0.065) : 0;
  const hedgedLots = Math.min(shortLots, longLots);
  const unhedgedShortLots = Math.max(shortLots - hedgedLots, 0);

  if (typeof maxLoss === 'number' && maxLoss <= 0 && unhedgedShortLots === 0) {
    const definedMargin = Math.abs(maxLoss) + hedgedLots * 18500;
    return Math.round(definedMargin);
  }

  const hedgedMargin = hedgedLots * 38000;
  const unhedgedMargin = unhedgedShortLots * avgNakedMarginPerLot;
  return Math.max(0, Math.round(hedgedMargin + unhedgedMargin));
}

export function computeStrategyMetrics(
  legs: StrategyLeg[],
  chain: OptionChainRow[],
  spot: number,
  daysToExpiry: number,
  expiries?: ExpiryOption[],
  volContext?: VolatilityContext
): StrategyMetrics {
  const activeLegs = legs.filter((l) => l.enabled);

  if (activeLegs.length === 0) {
    return {
      maxProfit: 0,
      maxLoss: 0,
      breakevens: [],
      netPremium: 0,
      netDelta: 0,
      netTheta: 0,
      netVega: 0,
      netGamma: 0,
      pop: 0,
      estimatedMargin: 0,
      riskRewardRatio: '—',
    };
  }

  let netPremium = 0;
  let netDelta = 0;
  let netTheta = 0;
  let netVega = 0;
  let netGamma = 0;

  const rowMap = new Map<number, OptionChainRow>();
  for (const r of chain) rowMap.set(r.strike, r);

  let rightTailSlope = 0;
  let minActiveDte = Infinity;
  const nowMs = Date.now();
  const effectiveVol = volContext ?? extractVolContextFromChain(chain);

  for (const leg of activeLegs) {
    const qty = Math.max(0, leg.lots) * getLotSize(leg.symbol);
    const sign = leg.side === 'BUY' ? 1 : -1;
    const entry = Number.isFinite(leg.entryPrice) ? leg.entryPrice : 0;
    netPremium += sign * entry * qty;

    if (leg.type === 'CE') {
      rightTailSlope += sign * qty;
    }

    const row = rowMap.get(leg.strike);
    const iv = row ? (leg.type === 'CE' ? row.call.iv : row.put.iv) : 14.0;
    const legDte = getLegDte(leg, daysToExpiry, expiries);
    const legExpiryMs = resolveLegExpiryTimestampMs(
      leg,
      daysToExpiry,
      expiries,
      nowMs
    );
    const minsRemaining = Math.max((legExpiryMs - nowMs) / 60_000, 0);
    const effectiveMinutes =
      minsRemaining > 0 ? minsRemaining : legDte * MINUTES_PER_DAY;
    const effectiveDte = effectiveMinutes / MINUTES_PER_DAY;
    if (effectiveDte < minActiveDte) minActiveDte = effectiveDte;

    const effectiveLegIv = resolveTimeAdjustedIv({
      baseIvPercent: iv,
      minutesRemaining: effectiveMinutes,
      volContext: effectiveVol,
    });

    const greeks = blackScholesRawFromMinutes(
      spot,
      leg.strike,
      effectiveMinutes,
      effectiveLegIv,
      leg.type,
      0
    );

    netDelta += sign * greeks.delta * qty;
    netTheta += sign * greeks.theta * qty;
    netVega += sign * greeks.vega * qty;
    netGamma += sign * greeks.gamma * qty;
  }

  const uniqueStrikes = Array.from(new Set(activeLegs.map((l) => l.strike)))
    .filter((s) => Number.isFinite(s) && s >= 0)
    .sort((a, b) => a - b);
  const minStrike = uniqueStrikes[0] ?? 0;
  const maxStrike = uniqueStrikes[uniqueStrikes.length - 1] ?? Math.max(spot, 100);
  const rightTailSpot = maxStrike + Math.max(10000, Math.round(maxStrike * 0.5));

  const { isCalendar, evaluate: evaluateExpiryPnl } = createExpiryPnlEvaluator(
    activeLegs,
    chain,
    daysToExpiry,
    expiries,
    spot,
    nowMs,
    effectiveVol
  );

  const criticalSpots = Array.from(new Set([0, ...uniqueStrikes, rightTailSpot])).sort(
    (a, b) => a - b
  );
  const criticalPayoffs = criticalSpots.map((s) => ({
    spot: s,
    pnl: evaluateExpiryPnl(s),
  }));

  const evalSpotsSet = new Set<number>(criticalSpots);
  if (spot > 0) evalSpotsSet.add(Number(spot.toFixed(2)));
  const scanStart = Math.max(0, Math.floor(minStrike - Math.max(3000, minStrike * 0.2)));
  const scanEnd = Math.ceil(maxStrike + Math.max(3000, maxStrike * 0.2));
  const scanStep = Math.max(Math.round((scanEnd - scanStart) / 240), 1);
  for (let s = scanStart; s <= scanEnd; s += scanStep) {
    evalSpotsSet.add(s);
  }
  if (isCalendar) {
    const wingSteps = 24;
    if (scanStart > 0) {
      const leftStep = scanStart / wingSteps;
      for (let i = 1; i < wingSteps; i++) {
        evalSpotsSet.add(Number((i * leftStep).toFixed(2)));
      }
    }
    if (rightTailSpot > scanEnd) {
      const rightStep = (rightTailSpot - scanEnd) / wingSteps;
      for (let i = 1; i < wingSteps; i++) {
        evalSpotsSet.add(Number((scanEnd + i * rightStep).toFixed(2)));
      }
    }
  }
  for (const st of uniqueStrikes) {
    if (st - 0.01 >= 0) evalSpotsSet.add(Number((st - 0.01).toFixed(2)));
    evalSpotsSet.add(st);
    evalSpotsSet.add(Number((st + 0.01).toFixed(2)));
  }

  const evaluatedSpots = Array.from(evalSpotsSet).sort((a, b) => a - b);
  const evaluatedPayoffPoints = evaluatedSpots.map((s) => ({
    spot: s,
    pnl: evaluateExpiryPnl(s),
  }));
  const evaluatedPayoffs = evaluatedPayoffPoints.map((p) => p.pnl);

  const maxFiniteProfit = Math.max(...evaluatedPayoffs);
  const minFiniteLoss = Math.min(...evaluatedPayoffs);

  let isUnlimitedProfit = rightTailSlope > 0;
  let isUnlimitedLoss = rightTailSlope < 0;

  if (isCalendar) {
    const tailDelta = Math.max(5000, Math.round(maxStrike * 0.25));
    const tailPnlA = criticalPayoffs[criticalPayoffs.length - 1].pnl;
    const tailPnlB = evaluateExpiryPnl(rightTailSpot + tailDelta);
    const empiricalRightSlope = (tailPnlB - tailPnlA) / tailDelta;
    isUnlimitedProfit = rightTailSlope > 0 && empiricalRightSlope > 0.05;
    isUnlimitedLoss = rightTailSlope < 0 && empiricalRightSlope < -0.05;
  }

  const maxProfit: number | 'UNLIMITED' =
    isUnlimitedProfit ? 'UNLIMITED' : normalizeZero(maxFiniteProfit);
  const maxLoss: number | 'UNLIMITED' =
    isUnlimitedLoss ? 'UNLIMITED' : normalizeZero(minFiniteLoss);

  const EPS = 0.01;
  const breakevens: number[] = [];
  const breakevenSource = isCalendar ? evaluatedPayoffPoints : criticalPayoffs;
  for (let i = 0; i < breakevenSource.length - 1; i++) {
    const x1 = breakevenSource[i].spot;
    const y1 = breakevenSource[i].pnl;
    const x2 = breakevenSource[i + 1].spot;
    const y2 = breakevenSource[i + 1].pnl;

    if (Math.abs(y1) <= EPS && x1 > 0) {
      const prevY = i > 0 ? breakevenSource[i - 1].pnl : y1;
      const leavesZero = Math.abs(y2) > EPS || Math.abs(prevY) > EPS;
      if (leavesZero && !breakevens.some((b) => Math.abs(b - x1) < 0.5)) {
        breakevens.push(Number(x1.toFixed(2)));
      }
      continue;
    }

    if ((y1 < -EPS && y2 > EPS) || (y1 > EPS && y2 < -EPS)) {
      let zeroX = x1 - (y1 * (x2 - x1)) / (y2 - y1);
      if (isCalendar) {
        let lo = x1;
        let hi = x2;
        let loY = y1;
        for (let iter = 0; iter < 16; iter++) {
          const mid = (lo + hi) / 2;
          const midY = evaluateExpiryPnl(mid);
          if (Math.abs(midY) <= EPS) {
            zeroX = mid;
            break;
          }
          if ((loY < 0 && midY < 0) || (loY > 0 && midY > 0)) {
            lo = mid;
            loY = midY;
          } else {
            hi = mid;
          }
          zeroX = (lo + hi) / 2;
        }
      }
      if (zeroX > 0 && !breakevens.some((b) => Math.abs(b - zeroX) < 0.5)) {
        breakevens.push(Number(zeroX.toFixed(2)));
      }
    }
  }

  const atmStrike = getATMStrike(spot, chain);
  const atmRow = rowMap.get(atmStrike);
  const atmIV = atmRow ? (atmRow.call.iv + atmRow.put.iv) / 2 : 14.0;
  const pop = calculateProbabilityOfProfit(
    activeLegs,
    breakevens,
    spot,
    Number.isFinite(minActiveDte) ? minActiveDte : daysToExpiry,
    atmIV,
    evaluateExpiryPnl
  );

  const estimatedMargin = estimateStrategyMargin(
    activeLegs,
    spot,
    netPremium,
    maxLoss
  );

  let riskRewardRatio = '—';
  if (maxProfit === 'UNLIMITED' && typeof maxLoss === 'number' && maxLoss < 0) {
    riskRewardRatio = '∞ : 1';
  } else if (maxLoss === 'UNLIMITED') {
    riskRewardRatio = 'Unlimited Risk';
  } else if (
    typeof maxProfit === 'number' &&
    typeof maxLoss === 'number' &&
    maxLoss < 0
  ) {
    const ratio = maxProfit / Math.abs(maxLoss);
    riskRewardRatio = `1 : ${ratio.toFixed(2)}`;
  }

  return {
    maxProfit,
    maxLoss,
    breakevens,
    netPremium: normalizeZero(netPremium),
    netDelta: Number(netDelta.toFixed(2)),
    netTheta: Math.round(netTheta),
    netVega: Math.round(netVega),
    netGamma: Number(netGamma.toFixed(4)),
    pop,
    estimatedMargin,
    riskRewardRatio,
  };
}

export function buildPayoffSeries(
  legs: StrategyLeg[],
  chain: OptionChainRow[],
  spot: number,
  daysPassed: number,
  defaultDte: number,
  ivShiftPercent: number,
  rangePercent = 5,
  expiries?: ExpiryOption[],
  breakevens: number[] = [],
  targetTimestampMs?: number,
  nowTimestampMs?: number,
  targetSpot?: number,
  strikeIvDeltaMap?: Record<string, number>,
  volContext?: VolatilityContext
): PayoffChartPoint[] {
  const activeLegs = legs.filter((l) => l.enabled);
  const center = spot > 0 ? spot : 25000;
  const roundUnit =
    center > 10000 ? 50 : center > 2000 ? 25 : center > 500 ? 10 : 5;
  const pad = roundUnit * 3;

  let minSpot = Math.max(
    0,
    Math.floor((center * (1 - rangePercent / 100)) / roundUnit) * roundUnit
  );
  let maxSpot =
    Math.ceil((center * (1 + rangePercent / 100)) / roundUnit) * roundUnit;

  if (activeLegs.length > 0) {
    const legStrikes = activeLegs.map((l) => l.strike);
    const minLegStrike = Math.min(...legStrikes);
    const maxLegStrike = Math.max(...legStrikes);
    if (minLegStrike < minSpot) {
      minSpot = Math.max(
        0,
        Math.floor((minLegStrike - pad) / roundUnit) * roundUnit
      );
    }
    if (maxLegStrike > maxSpot) {
      maxSpot = Math.ceil((maxLegStrike + pad) / roundUnit) * roundUnit;
    }
  }

  for (const be of breakevens) {
    if (be > 0 && Math.abs(be - center) <= center * 0.25) {
      if (be < minSpot) {
        minSpot = Math.max(0, Math.floor((be - pad) / roundUnit) * roundUnit);
      }
      if (be > maxSpot) {
        maxSpot = Math.ceil((be + pad) / roundUnit) * roundUnit;
      }
    }
  }

  if (targetSpot !== undefined && Number.isFinite(targetSpot) && targetSpot > 0) {
    if (targetSpot < minSpot) {
      minSpot = Math.max(
        0,
        Math.floor((targetSpot - roundUnit) / roundUnit) * roundUnit
      );
    }
    if (targetSpot > maxSpot) {
      maxSpot = Math.ceil((targetSpot + roundUnit) / roundUnit) * roundUnit;
    }
  }

  const sampleSet = new Set<number>();
  const span = Math.max(maxSpot - minSpot, roundUnit);
  const step = Math.max(Number((span / 100).toFixed(2)), 0.5);

  for (let s = minSpot; s <= maxSpot + step * 0.25; s += step) {
    const clamped = Math.min(s, maxSpot);
    sampleSet.add(Number(clamped.toFixed(2)));
  }
  if (spot > 0) {
    sampleSet.add(Number(spot.toFixed(2)));
  }
  if (targetSpot !== undefined && Number.isFinite(targetSpot) && targetSpot > 0) {
    sampleSet.add(Number(targetSpot.toFixed(2)));
  }

  for (const leg of activeLegs) {
    sampleSet.add(leg.strike);
  }
  for (const be of breakevens) {
    if (be >= minSpot && be <= maxSpot) {
      sampleSet.add(Number(be.toFixed(2)));
    }
  }

  const sortedSpots = Array.from(sampleSet).sort((a, b) => a - b);
  const effectiveNowMs = nowTimestampMs ?? Date.now();
  const effectiveVol = volContext ?? extractVolContextFromChain(chain);
  const { evaluate: evaluateExpiryPnl } = createExpiryPnlEvaluator(
    activeLegs,
    chain,
    defaultDte,
    expiries,
    spot,
    effectiveNowMs,
    effectiveVol
  );

  return sortedSpots.map((s) => ({
    spot: s,
    expiryPnl: evaluateExpiryPnl(s),
    targetPnl: computeTargetPnlAtSpot(
      s,
      activeLegs,
      chain,
      daysPassed,
      defaultDte,
      ivShiftPercent,
      expiries,
      spot,
      targetTimestampMs,
      nowTimestampMs,
      strikeIvDeltaMap,
      effectiveVol
    ),
  }));
}

export function createPresetStrategy(
  preset: StrategyPresetKey,
  chain: OptionChainRow[],
  spot: number,
  expiryId = '2026-11-23',
  symbol = 'NIFTY'
): StrategyLeg[] {
  if (chain.length === 0) return [];
  const atm = getATMStrike(spot, chain);
  const findRow = (strike: number) =>
    chain.find((r) => r.strike === strike) ||
    chain.reduce((prev, curr) =>
      Math.abs(curr.strike - strike) < Math.abs(prev.strike - strike) ? curr : prev
    );

  const mkLeg = (
    idx: number,
    side: 'BUY' | 'SELL',
    type: 'CE' | 'PE',
    targetStrike: number
  ): StrategyLeg => {
    const row = findRow(targetStrike);
    return {
      id: `leg-${Date.now()}-${idx}`,
      symbol,
      side,
      type,
      strike: row.strike,
      expiry: expiryId,
      lots: 1,
      entryPrice: type === 'CE' ? row.call.ltp : row.put.ltp,
      enabled: true,
    };
  };

  switch (preset) {
    case 'LONG_STRADDLE':
      return [mkLeg(1, 'BUY', 'CE', atm), mkLeg(2, 'BUY', 'PE', atm)];
    case 'SHORT_STRANGLE':
      return [mkLeg(1, 'SELL', 'CE', atm + 200), mkLeg(2, 'SELL', 'PE', atm - 200)];
    case 'BULL_CALL_SPREAD':
      return [mkLeg(1, 'BUY', 'CE', atm), mkLeg(2, 'SELL', 'CE', atm + 200)];
    case 'IRON_CONDOR':
      return [
        mkLeg(1, 'SELL', 'CE', atm + 200),
        mkLeg(2, 'BUY', 'CE', atm + 400),
        mkLeg(3, 'SELL', 'PE', atm - 200),
        mkLeg(4, 'BUY', 'PE', atm - 400),
      ];
  }
}