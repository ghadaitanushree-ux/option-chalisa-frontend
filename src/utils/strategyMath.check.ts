import assert from 'node:assert/strict';
import {
  ExpiryOption,
  LiveChainSnapshot,
  OptionChainRow,
  StrategyLeg,
} from '../types/options';
import {
  blackScholesFromMinutes,
  blackScholesRawFromMinutes,
  normCDF,
  normPDF,
  resolveTimeAdjustedIv,
} from './blackScholes';
import {
  buildPayoffSeries,
  computeExpiryPnlAtSpot,
  computeNearExpiryPnlAtSpot,
  computeStrategyMetrics,
  computeTargetPnlAtSpot,
  getLotSize,
  istDateTimeToEpochMs,
} from './strategyMath';

function makeRow(
  strike: number,
  ceLtp: number,
  ceIv: number,
  peLtp: number,
  peIv: number
): OptionChainRow {
  return {
    strike,
    call: {
      ltp: ceLtp,
      ltpChangePct: 0,
      iv: ceIv,
      oi: 100000,
      oiChange: 0,
      oiChangePct: 0,
      volume: 50000,
      delta: 0.5,
      gamma: 0.001,
      theta: -12,
      vega: 8,
    },
    put: {
      ltp: peLtp,
      ltpChangePct: 0,
      iv: peIv,
      oi: 100000,
      oiChange: 0,
      oiChangePct: 0,
      volume: 50000,
      delta: -0.5,
      gamma: 0.001,
      theta: -12,
      vega: 8,
    },
  };
}

// Reference IST timestamp: 28 Dec 2026 11:30 AM IST (1d before 29 Dec, 8d before 05 Jan)
const spot = 25305;
const nowMs = istDateTimeToEpochMs('2026-12-28', 11, 30);
const nearExpiryMs = istDateTimeToEpochMs('2026-12-29', 15, 30);

const expiries: ExpiryOption[] = [
  {
    id: '2026-12-29',
    label: '29 Dec 2026',
    shortLabel: '29 Dec',
    daysToExpiry: 1,
    isMonthly: false,
    ivMultiplier: 1,
  },
  {
    id: '2027-01-05',
    label: '05 Jan 2027',
    shortLabel: '05 Jan',
    daysToExpiry: 8,
    isMonthly: false,
    ivMultiplier: 1,
  },
];

// Active chain: 29 Dec ONLY (25450 CE is only ₹45 because it expires in ~1 day)
const nearChain29Dec: OptionChainRow[] = [
  makeRow(25250, 175, 13.5, 95, 13.8),
  makeRow(25300, 145, 13.2, 120, 13.5),
  makeRow(25350, 102, 13.0, 155, 13.3),
  makeRow(25450, 45, 12.6, 235, 13.0),
];

// Far chain: 05 Jan (25450 CE is ₹218 with ~8 DTE)
const farChain05Jan: OptionChainRow[] = [
  makeRow(25300, 310, 14.0, 260, 14.2),
  makeRow(25450, 218, 13.8, 365, 14.0),
];

const lotSize = getLotSize('NIFTY');

// Fixture: SELL 29 Dec 25300 CE (entry 130, live 145 => -15 pts)
//          BUY  05 Jan 25450 CE (entry 230, live 218 => -12 pts)
// Expected mark-to-market at live spot: (-15 + -12) * 65 = -₹1,755
// Without far chain loaded:             (-15 + 0)   * 65 = -₹975
const calendarLegs: StrategyLeg[] = [
  {
    id: 'leg-near',
    symbol: 'NIFTY',
    expiry: '2026-12-29',
    strike: 25300,
    type: 'CE',
    side: 'SELL',
    lots: 1,
    entryPrice: 130,
    enabled: true,
  },
  {
    id: 'leg-far',
    symbol: 'NIFTY',
    expiry: '2027-01-05',
    strike: 25450,
    type: 'CE',
    side: 'BUY',
    lots: 1,
    entryPrice: 230,
    enabled: true,
  },
];

// 1) Near-expiry chain ONLY (no far chain snapshot yet) — must NOT jump to -₹8.6k!
const projectedWithoutFarChain = computeTargetPnlAtSpot(
  spot,
  calendarLegs,
  nearChain29Dec,
  0,
  1,
  0,
  expiries,
  spot,
  nowMs,
  nowMs,
  undefined,
  { activeExpiryId: '2026-12-29' }
);
const expectedWithoutFarChain = (130 - 145) * lotSize; // -₹975
assert.ok(
  Math.abs(projectedWithoutFarChain - expectedWithoutFarChain) < 100,
  `Expected ~${expectedWithoutFarChain} without far chain, got ${projectedWithoutFarChain}`
);

// 2) Both expiry chains loaded in liveChainsByKey — must match exact MTM (-₹1,755)
const liveChainsByKey: Record<string, LiveChainSnapshot> = {
  'NIFTY::2026-12-29': {
    symbol: 'NIFTY',
    expiry: '2026-12-29',
    spot,
    prevClose: 25300,
    chain: nearChain29Dec,
    updatedAt: nowMs,
  },
  'NIFTY::2027-01-05': {
    symbol: 'NIFTY',
    expiry: '2027-01-05',
    spot,
    prevClose: 25300,
    chain: farChain05Jan,
    updatedAt: nowMs,
  },
};

const projectedWithBothChains = computeTargetPnlAtSpot(
  spot,
  calendarLegs,
  nearChain29Dec,
  0,
  1,
  0,
  expiries,
  spot,
  nowMs,
  nowMs,
  undefined,
  { activeExpiryId: '2026-12-29', liveChainsByKey }
);
const expectedWithBothChains = ((130 - 145) + (218 - 230)) * lotSize; // -₹1,755
assert.ok(
  Math.abs(projectedWithBothChains - expectedWithBothChains) < 100,
  `Expected ~${expectedWithBothChains} with both chains, got ${projectedWithBothChains}`
);

// 3) Near-expiry payoff & buildPayoffSeries consistency check
const metrics = computeStrategyMetrics(
  calendarLegs,
  nearChain29Dec,
  spot,
  1,
  expiries,
  { activeExpiryId: '2026-12-29', liveChainsByKey }
);
const series = buildPayoffSeries(
  calendarLegs,
  nearChain29Dec,
  spot,
  0,
  1,
  0,
  5,
  expiries,
  metrics.breakevens,
  nowMs,
  nowMs,
  spot,
  undefined,
  { activeExpiryId: '2026-12-29', liveChainsByKey }
);
const spotPoint = series.find((p) => Math.abs(p.spot - spot) < 0.01);
assert.ok(spotPoint, 'buildPayoffSeries must include exact spot point');
assert.equal(spotPoint.targetPnl, projectedWithBothChains);
assert.equal(
  spotPoint.expiryPnl,
  computeNearExpiryPnlAtSpot(spot, calendarLegs, nearChain29Dec, 1, expiries, spot, nowMs, {
    activeExpiryId: '2026-12-29',
    liveChainsByKey,
  })
);
const nearExpiryAtSpot = computeTargetPnlAtSpot(
  spot,
  calendarLegs,
  nearChain29Dec,
  0,
  1,
  0,
  expiries,
  spot,
  nearExpiryMs,
  nowMs,
  undefined,
  { activeExpiryId: '2026-12-29', liveChainsByKey }
);
assert.equal(spotPoint.expiryPnl, nearExpiryAtSpot);

// 4) Same-expiry Bull Call Spread sanity check (unchanged behavior)
const bullCallLegs: StrategyLeg[] = [
  {
    id: 'bcs-buy',
    symbol: 'NIFTY',
    expiry: '2026-12-29',
    strike: 25300,
    type: 'CE',
    side: 'BUY',
    lots: 1,
    entryPrice: 145,
    enabled: true,
  },
  {
    id: 'bcs-sell',
    symbol: 'NIFTY',
    expiry: '2026-12-29',
    strike: 25450,
    type: 'CE',
    side: 'SELL',
    lots: 1,
    entryPrice: 45,
    enabled: true,
  },
];
const bcsMetrics = computeStrategyMetrics(bullCallLegs, nearChain29Dec, spot, 1, expiries);
assert.equal(bcsMetrics.maxLoss, -100 * lotSize);
assert.equal(bcsMetrics.maxProfit, 50 * lotSize);
assert.equal(computeExpiryPnlAtSpot(25500, bullCallLegs), 50 * lotSize);
assert.equal(computeExpiryPnlAtSpot(25200, bullCallLegs), -100 * lotSize);

// 5) blackScholesRawFromMinutes + NaN/Infinity guards + resolveTimeAdjustedIv
const rawBs = blackScholesRawFromMinutes(spot, 25300, 1440, 13.5, 'CE', 0);
const roundedBs = blackScholesFromMinutes(spot, 25300, 1440, 13.5, 'CE', 0);
assert.equal(roundedBs.price, Number(rawBs.price.toFixed(2)));
assert.equal(roundedBs.delta, Number(rawBs.delta.toFixed(3)));
assert.ok(rawBs.price !== roundedBs.price || Math.abs(rawBs.price - roundedBs.price) < 0.005);

assert.equal(normCDF(Infinity), 1);
assert.equal(normCDF(-Infinity), 0);
assert.equal(normCDF(Number.NaN), 0.5);
assert.equal(normPDF(Number.NaN), 0);
assert.equal(normPDF(Infinity), 0);
const nanGuard = blackScholesRawFromMinutes(Number.NaN, 25300, Number.POSITIVE_INFINITY, Number.NaN, 'CE', 0);
assert.ok(Number.isFinite(nanGuard.price) && Number.isFinite(nanGuard.delta));

assert.equal(resolveTimeAdjustedIv(0.1), 1.0);
assert.equal(resolveTimeAdjustedIv(500), 250.0);
assert.equal(resolveTimeAdjustedIv(Number.NaN, { indiaVix: 18 }), 18);
assert.equal(resolveTimeAdjustedIv(15, { ivp: 50, ivShiftPercent: 2, strikeIvDelta: -1 }), 16);
assert.ok(resolveTimeAdjustedIv(15, { ivp: 90 }) > 15);
assert.ok(resolveTimeAdjustedIv(15, { ivp: 10 }) < 15);

// 6) netDelta multiplied by qty (lots * lotSize)
const singleLongCall: StrategyLeg[] = [
  {
    id: 'single-ce',
    symbol: 'NIFTY',
    expiry: '2026-12-29',
    strike: 25300,
    type: 'CE',
    side: 'BUY',
    lots: 2,
    entryPrice: 145,
    enabled: true,
  },
];
const singleMetrics = computeStrategyMetrics(singleLongCall, nearChain29Dec, spot, 1, expiries);
assert.ok(
  Math.abs(singleMetrics.netDelta) > 10,
  `Expected qty-scaled netDelta (>10 for 2 NIFTY lots), got ${singleMetrics.netDelta}`
);

// 7) Expired leg must NOT be resurrected via fallback DTE
const expiredLeg: StrategyLeg[] = [
  {
    id: 'expired-itm-ce',
    symbol: 'NIFTY',
    expiry: '2020-01-02',
    strike: 25000,
    type: 'CE',
    side: 'BUY',
    lots: 1,
    entryPrice: 100,
    enabled: true,
  },
];
const expiredMetrics = computeStrategyMetrics(expiredLeg, nearChain29Dec, spot, 5, expiries);
assert.equal(expiredMetrics.netTheta, 0);
assert.equal(expiredMetrics.netVega, 0);
assert.equal(expiredMetrics.netGamma, 0);
assert.equal(expiredMetrics.netDelta, lotSize); // 1 * 1 * 65

console.log('PASS calendarSpreadFixture', {
  projectedWithoutFarChain,
  expectedWithoutFarChain,
  projectedWithBothChains,
  expectedWithBothChains,
  calendarMaxProfit: metrics.maxProfit,
  calendarMaxLoss: metrics.maxLoss,
  bcsMaxProfit: bcsMetrics.maxProfit,
  bcsMaxLoss: bcsMetrics.maxLoss,
  singleLongCallNetDelta: singleMetrics.netDelta,
  expiredNetDelta: expiredMetrics.netDelta,
});
