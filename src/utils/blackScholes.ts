import { OptionType } from '../types/options';

const RISK_FREE_RATE = 0.065; // ~6.5% RBI T-bill proxy
const DIVIDEND_YIELD = 0.012; // ~1.2% NIFTY 50 dividend yield

export const MINUTES_PER_DAY = 1440;
export const MINUTES_PER_YEAR = 365 * MINUTES_PER_DAY;

// Abramowitz & Stegun normal CDF approximation (error < 7.5e-8)
export function normCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + p * absX);
  const y =
    1.0 -
    ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return 0.5 * (1.0 + sign * y);
}

export function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export interface BSResult {
  price: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface VolatilityContext {
  indiaVix?: number;
  /** 0–100 scale (Implied Volatility Percentile). 50 = neutral anchor */
  ivp?: number;
  /** Optional term-structure slope adjustment per 30 DTE */
  termStructureSlope?: number;
}

/**
 * Unrounded Black-Scholes engine for high-precision Greek aggregation,
 * IV solving, and multi-expiry calendar payoff math.
 */
export function blackScholesRawFromMinutes(
  spot: number,
  strike: number,
  minutesRemaining: number,
  ivPercent: number,
  type: OptionType,
  minOptionPrice = 0
): BSResult {
  const safeSpot = Math.max(spot, 0);
  const safeStrike = Math.max(strike, 0.01);
  const sigma = Math.min(Math.max(ivPercent / 100, 0.01), 3.0);
  const T = Math.max(minutesRemaining, 0) / MINUTES_PER_YEAR;

  if (T <= 1e-9) {
    const intrinsic =
      type === 'CE'
        ? Math.max(safeSpot - safeStrike, 0)
        : Math.max(safeStrike - safeSpot, 0);
    const delta =
      type === 'CE'
        ? safeSpot > safeStrike
          ? 1
          : safeSpot === safeStrike
            ? 0.5
            : 0
        : safeSpot < safeStrike
          ? -1
          : safeSpot === safeStrike
            ? -0.5
            : 0;
    return {
      price: intrinsic,
      delta,
      gamma: 0,
      theta: 0,
      vega: 0,
    };
  }

  const sqrtT = Math.sqrt(T);
  const r = RISK_FREE_RATE;
  const q = DIVIDEND_YIELD;
  const dfR = Math.exp(-r * T);
  const dfQ = Math.exp(-q * T);
  const spotForLog = Math.max(safeSpot, 1e-6);

  const d1 =
    (Math.log(spotForLog / safeStrike) + (r - q + 0.5 * sigma * sigma) * T) /
    (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  const nd1 = normCDF(d1);
  const nd2 = normCDF(d2);
  const nPdfD1 = normPDF(d1);

  const rawPrice =
    type === 'CE'
      ? safeSpot * dfQ * nd1 - safeStrike * dfR * nd2
      : safeStrike * dfR * (1 - nd2) - safeSpot * dfQ * (1 - nd1);

  const price = Math.max(rawPrice, minOptionPrice);
  const delta = type === 'CE' ? dfQ * nd1 : dfQ * (nd1 - 1);
  const gamma = (dfQ * nPdfD1) / (spotForLog * sigma * sqrtT);
  const vega = (safeSpot * dfQ * nPdfD1 * sqrtT) / 100; // per 1% IV shift

  const term1 = -(safeSpot * dfQ * nPdfD1 * sigma) / (2 * sqrtT);
  const thetaAnnual =
    type === 'CE'
      ? term1 - r * safeStrike * dfR * nd2 + q * safeSpot * dfQ * nd1
      : term1 + r * safeStrike * dfR * (1 - nd2) - q * safeSpot * dfQ * (1 - nd1);

  const theta = thetaAnnual / 365;

  return {
    price,
    delta,
    gamma,
    theta,
    vega,
  };
}

/**
 * Combines leg IV, India VIX anchor, IVP (0-100), and time-to-expiry
 * into a smooth, bounded effective volatility (%).
 */
export function resolveTimeAdjustedIv(params: {
  baseIvPercent: number;
  minutesRemaining: number;
  ivShiftPercent?: number;
  strikeIvDelta?: number;
  volContext?: VolatilityContext;
}): number {
  const {
    baseIvPercent,
    minutesRemaining,
    ivShiftPercent = 0,
    strikeIvDelta = 0,
    volContext,
  } = params;

  const safeBase =
    Number.isFinite(baseIvPercent) && baseIvPercent > 0.5 ? baseIvPercent : 14.0;
  const days = Math.max(minutesRemaining, 0) / MINUTES_PER_DAY;

  let vixBlend = safeBase;
  if (
    volContext?.indiaVix &&
    Number.isFinite(volContext.indiaVix) &&
    volContext.indiaVix > 5
  ) {
    // Near expiry contracts rely more on local chain IV; longer tenors lean slightly toward India VIX
    const vixWeight = Math.min(0.35, Math.max(0.05, days / 120));
    vixBlend = safeBase * (1 - vixWeight) + volContext.indiaVix * vixWeight;
  }

  let ivpAdjustment = 0;
  if (volContext?.ivp !== undefined && Number.isFinite(volContext.ivp)) {
    const clampedIvp = Math.min(Math.max(volContext.ivp, 0), 100);
    // Centered at IVP=50; scales gently with time so short-dated legs don't explode
    const timeFactor = Math.min(1, Math.sqrt(Math.max(days, 0.25) / 30));
    ivpAdjustment = ((clampedIvp - 50) / 50) * 2.5 * timeFactor;
  }

  const slope = volContext?.termStructureSlope ?? 0;
  const termAdj = slope * (days / 30);

  const effective =
    vixBlend + ivpAdjustment + termAdj + ivShiftPercent + strikeIvDelta;
  return Math.min(Math.max(effective, 1.0), 250.0);
}

export function blackScholesFromMinutes(
  spot: number,
  strike: number,
  minutesRemaining: number,
  ivPercent: number,
  type: OptionType,
  minOptionPrice = 0
): BSResult {
  const raw = blackScholesRawFromMinutes(
    spot,
    strike,
    minutesRemaining,
    ivPercent,
    type,
    minOptionPrice
  );

  return {
    price: Number(raw.price.toFixed(2)),
    delta: Number(raw.delta.toFixed(4)),
    gamma: Number(raw.gamma.toFixed(6)),
    theta: Number(raw.theta.toFixed(2)),
    vega: Number(raw.vega.toFixed(2)),
  };
}

export function blackScholes(
  spot: number,
  strike: number,
  daysToExpiry: number,
  ivPercent: number,
  type: OptionType
): BSResult {
  const safeDays = Math.max(daysToExpiry, 0);
  const minOptionPrice = safeDays >= 0.5 ? 0.05 : 0;
  return blackScholesFromMinutes(
    spot,
    strike,
    safeDays * MINUTES_PER_DAY,
    ivPercent,
    type,
    minOptionPrice
  );
}