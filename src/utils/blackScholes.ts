import { OptionType } from '../types/options';

const RISK_FREE_RATE = 0.065; // ~6.5% RBI T-bill proxy
const DIVIDEND_YIELD = 0.012; // ~1.2% NIFTY 50 dividend yield

export const MINUTES_PER_DAY = 1440;
export const MINUTES_PER_YEAR = 365 * MINUTES_PER_DAY;

export const MIN_IV_PERCENT = 1.0;
export const MAX_IV_PERCENT = 250.0;

export interface VolatilityContext {
  baseIv?: number;
  indiaVix?: number;
  ivp?: number;
  ivShiftPercent?: number;
  ivMultiplier?: number;
  strikeIvDelta?: number;
}

/**
 * Resolves an effective implied volatility percentage adjusted for VIX fallback,
 * expiry multiplier, optional IVP context, global IV shift, and per-strike delta.
 * Always bounded to [1.0, 250.0].
 */
export function resolveTimeAdjustedIv(
  baseIvPercent: number,
  context?: VolatilityContext
): number {
  const base =
    Number.isFinite(baseIvPercent) && baseIvPercent > 0
      ? baseIvPercent
      : context?.baseIv !== undefined &&
        Number.isFinite(context.baseIv) &&
        context.baseIv > 0
      ? context.baseIv
      : context?.indiaVix !== undefined &&
        Number.isFinite(context.indiaVix) &&
        context.indiaVix > 0
      ? context.indiaVix
      : 14.0;

  const multiplier =
    context?.ivMultiplier !== undefined &&
    Number.isFinite(context.ivMultiplier) &&
    context.ivMultiplier > 0
      ? context.ivMultiplier
      : 1;

  // Neutral (1.0x) when IVP is omitted or 50; gentle tilt only when explicitly provided.
  const ivpFactor =
    context?.ivp !== undefined && Number.isFinite(context.ivp)
      ? 1 + (Math.max(0, Math.min(100, context.ivp)) - 50) * 0.0025
      : 1;

  const shift =
    context?.ivShiftPercent !== undefined &&
    Number.isFinite(context.ivShiftPercent)
      ? context.ivShiftPercent
      : 0;

  const strikeDelta =
    context?.strikeIvDelta !== undefined &&
    Number.isFinite(context.strikeIvDelta)
      ? context.strikeIvDelta
      : 0;

  const adjusted = base * multiplier * ivpFactor + shift + strikeDelta;
  if (!Number.isFinite(adjusted)) return 14.0;
  return Math.max(MIN_IV_PERCENT, Math.min(MAX_IV_PERCENT, adjusted));
}

// Abramowitz & Stegun normal CDF approximation (error < 7.5e-8)
export function normCDF(x: number): number {
  if (!Number.isFinite(x)) {
    if (x === Infinity) return 1;
    if (x === -Infinity) return 0;
    return 0.5;
  }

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
  if (!Number.isFinite(x)) return 0;
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export interface BSResult {
  price: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

/**
 * Unrounded Black-Scholes calculation for internal IV solving and multi-expiry
 * pricing where intermediate rounding causes staircase error.
 */
export function blackScholesRawFromMinutes(
  spot: number,
  strike: number,
  minutesRemaining: number,
  ivPercent: number,
  type: OptionType,
  minOptionPrice = 0
): BSResult {
  const safeSpot = Number.isFinite(spot) ? Math.max(spot, 0) : 0;
  const safeStrike = Number.isFinite(strike) ? Math.max(strike, 0.01) : 0.01;
  const safeIv = Number.isFinite(ivPercent) ? ivPercent : 14.0;
  const sigma = Math.max(safeIv / 100, 0.01);
  const safeMinutes = Number.isFinite(minutesRemaining)
    ? Math.max(minutesRemaining, 0)
    : 0;
  const safeMinPrice = Number.isFinite(minOptionPrice)
    ? Math.max(minOptionPrice, 0)
    : 0;
  const T = safeMinutes / MINUTES_PER_YEAR;

  if (T <= 1e-8) {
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
      price: Math.max(intrinsic, safeMinPrice),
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

  const d1 =
    (Math.log(Math.max(safeSpot, 1) / safeStrike) +
      (r - q + 0.5 * sigma * sigma) * T) /
    (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  const nd1 = normCDF(d1);
  const nd2 = normCDF(d2);
  const nPdfD1 = normPDF(d1);

  const rawPrice =
    type === 'CE'
      ? safeSpot * dfQ * nd1 - safeStrike * dfR * nd2
      : safeStrike * dfR * (1 - nd2) - safeSpot * dfQ * (1 - nd1);

  const price = Math.max(rawPrice, safeMinPrice);
  const delta = type === 'CE' ? dfQ * nd1 : dfQ * (nd1 - 1);
  const gamma = (dfQ * nPdfD1) / (Math.max(safeSpot, 1) * sigma * sqrtT);
  const vega = (safeSpot * dfQ * nPdfD1 * sqrtT) / 100; // per 1% IV shift

  const term1 = -(safeSpot * dfQ * nPdfD1 * sigma) / (2 * sqrtT);
  const thetaAnnual =
    type === 'CE'
      ? term1 - r * safeStrike * dfR * nd2 + q * safeSpot * dfQ * nd1
      : term1 + r * safeStrike * dfR * (1 - nd2) - q * safeSpot * dfQ * (1 - nd1);

  const theta = thetaAnnual / 365;

  return {
    price: Number.isFinite(price) ? price : safeMinPrice,
    delta: Number.isFinite(delta) ? delta : 0,
    gamma: Number.isFinite(gamma) ? gamma : 0,
    theta: Number.isFinite(theta) ? theta : 0,
    vega: Number.isFinite(vega) ? vega : 0,
  };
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
    delta: Number(raw.delta.toFixed(3)),
    gamma: Number(raw.gamma.toFixed(5)),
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
  const safeDays = Number.isFinite(daysToExpiry) ? Math.max(daysToExpiry, 0) : 0;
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
