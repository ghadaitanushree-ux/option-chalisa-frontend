import { ExpiryOption, OptionChainRow } from '../types/options';
import { blackScholes } from '../utils/blackScholes';

export const INITIAL_NIFTY_SPOT = 25349.65;
// 25349.65 vs 25801.17 => -1.75% change matching the requested ticker bar
export const INITIAL_NIFTY_PREV_CLOSE = 25801.17;
export const INITIAL_FUT_PRICE = 25412.80;
export const INITIAL_INDIA_VIX = 14.82;
export const INITIAL_IVP = 42;

const INDEX_SYMBOLS = new Set([
  'NIFTY',
  'BANKNIFTY',
  'FINNIFTY',
  'MIDCPNIFTY',
  'NIFTYNXT50',
  'SENSEX',
  'BANKEX',
]);

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortExpiry(d: Date): string {
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

function getLastThursdayOfMonth(year: number, monthIdx: number): Date {
  const d = new Date(year, monthIdx + 1, 0);
  while (d.getDay() !== 4) {
    d.setDate(d.getDate() - 1);
  }
  return d;
}

/**
 * Generates upcoming valid future expiries relative to today (never past dates).
 * Weekly indices get upcoming Thursdays + monthly expiry; stocks get monthly expiries.
 */
export function buildDefaultExpiries(
  symbol = 'NIFTY',
  referenceDate: Date = new Date()
): ExpiryOption[] {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const sym = symbol.trim().toUpperCase();
  const isWeekly = INDEX_SYMBOLS.has(sym);

  const candidates: { date: Date; isMonthly: boolean }[] = [];

  // Collect upcoming 3 monthly expiries (last Thursday of month)
  const monthlyIsoSet = new Set<string>();
  for (let offset = 0; offset < 4; offset++) {
    const dt = getLastThursdayOfMonth(today.getFullYear(), today.getMonth() + offset);
    if (dt.getTime() >= today.getTime()) {
      const iso = toIsoDate(dt);
      monthlyIsoSet.add(iso);
      if (!isWeekly && candidates.length < 3) {
        candidates.push({ date: dt, isMonthly: true });
      }
    }
  }

  if (isWeekly) {
    const cursor = new Date(today);
    // Find next Thursday (day 4; SENSEX/BANKEX use Tuesday/Friday or Thursday—use nearest upcoming Thursday)
    const daysUntilThu = (4 - cursor.getDay() + 7) % 7;
    cursor.setDate(cursor.getDate() + daysUntilThu);

    while (candidates.length < 4) {
      const dt = new Date(cursor);
      const iso = toIsoDate(dt);
      candidates.push({
        date: dt,
        isMonthly: monthlyIsoSet.has(iso),
      });
      cursor.setDate(cursor.getDate() + 7);
    }
  }

  return candidates.map((c, idx) => {
    const id = toIsoDate(c.date);
    const shortLabel = formatShortExpiry(c.date);
    const daysToExpiry = Math.max(
      1,
      Math.round((c.date.getTime() - today.getTime()) / 86400000)
    );
    return {
      id,
      label: `${shortLabel} (${c.isMonthly ? 'Monthly' : 'Weekly'})`,
      shortLabel,
      daysToExpiry,
      isMonthly: c.isMonthly,
      ivMultiplier: Number(Math.max(0.88, 1.0 - idx * 0.03).toFixed(2)),
    };
  });
}

export const EXPIRY_OPTIONS: ExpiryOption[] = buildDefaultExpiries('NIFTY');

function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function computeStrikeIV(
  strike: number,
  spot: number,
  ivMultiplier: number,
  isPut: boolean
): number {
  const moneyness = (strike - spot) / spot;
  const baseAtmIV = 14.2 * ivMultiplier;
  const skew = moneyness < 0 ? Math.abs(moneyness) * 54 : Math.abs(moneyness) * 26;
  const smile = Math.pow(moneyness * 10, 2) * 0.42;
  const putBias = isPut ? 0.35 : -0.15;
  return Number(Math.max(baseAtmIV + skew + smile + putBias, 8.5).toFixed(2));
}

export function generateInitialOptionChain(
  spot: number,
  expiry: ExpiryOption,
  strikeStep = 50,
  lotSize = 65
): OptionChainRow[] {
  const step = strikeStep > 0 ? strikeStep : 50;
  const lot = lotSize > 0 ? lotSize : 65;
  const centerStrike = Number((Math.round(spot / step) * step).toFixed(2));
  const halfSteps = 15;
  const rows: OptionChainRow[] = [];

  for (let i = -halfSteps; i <= halfSteps; i++) {
    const strike = Number((centerStrike + i * step).toFixed(2));
    if (strike <= 0) continue;

    const callIV = computeStrikeIV(strike, spot, expiry.ivMultiplier, false);
    const putIV = computeStrikeIV(strike, spot, expiry.ivMultiplier, true);

    const callBS = blackScholes(spot, strike, expiry.daysToExpiry, callIV, 'CE');
    const putBS = blackScholes(spot, strike, expiry.daysToExpiry, putIV, 'PE');

    const isMajor = Math.abs(strike % (step * 10)) < 0.001;
    const isMid = Math.abs(strike % (step * 2)) < 0.001;
    const milestoneBoost = isMajor ? 2.45 : isMid ? 1.55 : 0.72;

    const distRatio = Math.abs(strike - spot) / Math.max(step * 12, 1);
    const bellEnvelope = Math.exp(-Math.pow(distRatio, 1.4));

    // Down market (-1.75%): heavy call writing above spot, put unwinding below
    const callWriterBias = strike >= spot ? 1.6 : 0.4;
    const putWriterBias = strike <= spot ? 1.45 : 0.36;

    const callOI = Math.max(
      Math.round(
        ((2900000 + seededNoise(strike + 11) * 1400000) *
          milestoneBoost *
          bellEnvelope *
          callWriterBias) /
          lot
      ) * lot,
      lot * 200
    );
    const putOI = Math.max(
      Math.round(
        ((2750000 + seededNoise(strike + 29) * 1450000) *
          milestoneBoost *
          bellEnvelope *
          putWriterBias) /
          lot
      ) * lot,
      lot * 200
    );

    const callOIChgPct = Number(
      (
        (strike >= spot ? 18.5 : -12.4) +
        (seededNoise(strike + 43) - 0.45) * 26
      ).toFixed(1)
    );
    const putOIChgPct = Number(
      (
        (strike <= spot ? 9.2 : -14.8) +
        (seededNoise(strike + 67) - 0.52) * 24
      ).toFixed(1)
    );

    const callOIChange = Math.round((callOI * (callOIChgPct / 100)) / lot) * lot;
    const putOIChange = Math.round((putOI * (putOIChgPct / 100)) / lot) * lot;

    // Realistic LTP % change for a -1.75% down day: Calls red, Puts green
    const callLtpChgPct = Number(
      (-24 - seededNoise(strike + 83) * 28).toFixed(1)
    );
    const putLtpChgPct = Number(
      (28 + seededNoise(strike + 97) * 46).toFixed(1)
    );

    rows.push({
      strike,
      call: {
        ltp: callBS.price,
        ltpChangePct: callLtpChgPct,
        iv: callIV,
        delta: callBS.delta,
        gamma: callBS.gamma,
        theta: callBS.theta,
        vega: callBS.vega,
        oi: callOI,
        oiChange: callOIChange,
        oiChangePct: callOIChgPct,
        volume: Math.round(callOI * (2.6 + seededNoise(strike + 101) * 3.1)),
      },
      put: {
        ltp: putBS.price,
        ltpChangePct: putLtpChgPct,
        iv: putIV,
        delta: putBS.delta,
        gamma: putBS.gamma,
        theta: putBS.theta,
        vega: putBS.vega,
        oi: putOI,
        oiChange: putOIChange,
        oiChangePct: putOIChgPct,
        volume: Math.round(putOI * (2.5 + seededNoise(strike + 211) * 3.2)),
      },
    });
  }

  return rows;
}

export function stepSimulatedChain(
  prevSpot: number,
  prevChain: OptionChainRow[],
  expiry: ExpiryOption,
  anchorSpot = INITIAL_NIFTY_SPOT,
  lotSize = 65
): { nextSpot: number; nextChain: OptionChainRow[] } {
  const lot = lotSize > 0 ? lotSize : 65;
  const pull = (anchorSpot - prevSpot) * 0.015;
  const shockScale = Math.max(anchorSpot * 0.00034, 0.12);
  const shock = (Math.random() - 0.5) * shockScale;
  const nextSpot = Number(Math.max(prevSpot + pull + shock, 1).toFixed(2));

  // Occasional realistic institutional OI unwinding burst (1.15 L to 8.5 L) on one near-ATM strike
  let burstIdx = -1;
  let burstSide: 'CE' | 'PE' = 'CE';
  let burstContracts = 0;
  if (prevChain.length > 0 && Math.random() < 0.14) {
    const mid = Math.floor(prevChain.length / 2);
    const offset = Math.floor((Math.random() - 0.5) * Math.min(9, prevChain.length));
    burstIdx = Math.max(0, Math.min(prevChain.length - 1, mid + offset));
    burstSide = Math.random() > 0.5 ? 'CE' : 'PE';
    const rawBurst = 115000 + Math.random() * 735000;
    burstContracts = Math.max(Math.round(rawBurst / lot) * lot, lot);
  }

  const nextChain = prevChain.map((row, idx) => {
    const nextCallIV = Number(
      Math.max(row.call.iv + (Math.random() - 0.5) * 0.06, 8.0).toFixed(2)
    );
    const nextPutIV = Number(
      Math.max(row.put.iv + (Math.random() - 0.5) * 0.06, 8.0).toFixed(2)
    );

    const callBS = blackScholes(nextSpot, row.strike, expiry.daysToExpiry, nextCallIV, 'CE');
    const putBS = blackScholes(nextSpot, row.strike, expiry.daysToExpiry, nextPutIV, 'PE');

    const tickRound = (val: number) =>
      Math.max(Number((Math.round(val * 20) / 20).toFixed(2)), 0.05);

    let callOIDelta =
      Math.random() > 0.6 ? Math.round((Math.random() - 0.45) * 280) * lot : 0;
    let putOIDelta =
      Math.random() > 0.6 ? Math.round((Math.random() - 0.45) * 280) * lot : 0;

    if (idx === burstIdx) {
      if (burstSide === 'CE') {
        callOIDelta = -burstContracts;
      } else {
        putOIDelta = -burstContracts;
      }
    }

    const minOi = lot * 50;
    const nextCallOI = Math.max(row.call.oi + callOIDelta, minOi);
    const nextPutOI = Math.max(row.put.oi + putOIDelta, minOi);
    const actualCallDelta = nextCallOI - row.call.oi;
    const actualPutDelta = nextPutOI - row.put.oi;
    const nextCallOIChg = row.call.oiChange + actualCallDelta;
    const nextPutOIChg = row.put.oiChange + actualPutDelta;

    return {
      strike: row.strike,
      call: {
        ...row.call,
        ltp: tickRound(callBS.price + (Math.random() - 0.5) * 0.25),
        iv: nextCallIV,
        delta: callBS.delta,
        gamma: callBS.gamma,
        theta: callBS.theta,
        vega: callBS.vega,
        oi: nextCallOI,
        oiChange: nextCallOIChg,
        oiChangePct: Number(((nextCallOIChg / nextCallOI) * 100).toFixed(1)),
        volume: row.call.volume + Math.round(Math.random() * 200) * lot,
      },
      put: {
        ...row.put,
        ltp: tickRound(putBS.price + (Math.random() - 0.5) * 0.25),
        iv: nextPutIV,
        delta: putBS.delta,
        gamma: putBS.gamma,
        theta: putBS.theta,
        vega: putBS.vega,
        oi: nextPutOI,
        oiChange: nextPutOIChg,
        oiChangePct: Number(((nextPutOIChg / nextPutOI) * 100).toFixed(1)),
        volume: row.put.volume + Math.round(Math.random() * 200) * lot,
      },
    };
  });

  return { nextSpot, nextChain };
}
