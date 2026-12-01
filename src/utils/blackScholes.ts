import { OptionType } from '../types/options';

const RISK_FREE_RATE = 0.065; // ~6.5% RBI T-bill proxy
const DIVIDEND_YIELD = 0.012; // ~1.2% NIFTY 50 dividend yield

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

export function blackScholes(
  spot: number,
  strike: number,
  daysToExpiry: number,
  ivPercent: number,
  type: OptionType
): BSResult {
  const sigma = Math.max(ivPercent / 100, 0.01);
  const T = Math.max(daysToExpiry, 0) / 365;

  if (T <= 1e-6) {
    const intrinsic = type === 'CE' ? Math.max(spot - strike, 0) : Math.max(strike - spot, 0);
    const delta =
      type === 'CE'
        ? spot > strike
          ? 1
          : spot === strike
          ? 0.5
          : 0
        : spot < strike
        ? -1
        : spot === strike
        ? -0.5
        : 0;
    return { price: intrinsic, delta, gamma: 0, theta: 0, vega: 0 };
  }

  const sqrtT = Math.sqrt(T);
  const r = RISK_FREE_RATE;
  const q = DIVIDEND_YIELD;
  const dfR = Math.exp(-r * T);
  const dfQ = Math.exp(-q * T);

  const d1 =
    (Math.log(Math.max(spot, 1) / strike) + (r - q + 0.5 * sigma * sigma) * T) /
    (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  const nd1 = normCDF(d1);
  const nd2 = normCDF(d2);
  const nPdfD1 = normPDF(d1);

  const price =
    type === 'CE'
      ? Math.max(spot * dfQ * nd1 - strike * dfR * nd2, 0.05)
      : Math.max(strike * dfR * (1 - nd2) - spot * dfQ * (1 - nd1), 0.05);

  const delta = type === 'CE' ? dfQ * nd1 : dfQ * (nd1 - 1);
  const gamma = (dfQ * nPdfD1) / (spot * sigma * sqrtT);
  const vega = (spot * dfQ * nPdfD1 * sqrtT) / 100; // per 1% IV shift

  const term1 = -(spot * dfQ * nPdfD1 * sigma) / (2 * sqrtT);
  const thetaAnnual =
    type === 'CE'
      ? term1 - r * strike * dfR * nd2 + q * spot * dfQ * nd1
      : term1 + r * strike * dfR * (1 - nd2) - q * spot * dfQ * (1 - nd1);

  const theta = thetaAnnual / 365;

  return {
    price: Number(price.toFixed(2)),
    delta: Number(delta.toFixed(3)),
    gamma: Number(gamma.toFixed(5)),
    theta: Number(theta.toFixed(2)),
    vega: Number(vega.toFixed(2)),
  };
}
