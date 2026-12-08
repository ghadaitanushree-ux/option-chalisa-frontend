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

export function blackScholesFromMinutes(
  spot: number,
  strike: number,
  minutesRemaining: number,
  ivPercent: number,
  type: OptionType,
  minOptionPrice = 0
): BSResult {
  const safeSpot = Math.max(spot, 0);
  const safeStrike = Math.max(strike, 0.01);
  const sigma = Math.max(ivPercent / 100, 0.01);
  const T = Math.max(minutesRemaining, 0) / MINUTES_PER_YEAR;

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
      price: Number(intrinsic.toFixed(2)),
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

  const price = Math.max(rawPrice, minOptionPrice);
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
    price: Number(price.toFixed(2)),
    delta: Number(delta.toFixed(3)),
    gamma: Number(gamma.toFixed(5)),
    theta: Number(theta.toFixed(2)),
    vega: Number(vega.toFixed(2)),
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

