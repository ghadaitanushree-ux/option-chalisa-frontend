import {
  ExpiryOption,
  OptionChainRow,
  StrategyLeg,
  StrategyMetrics,
} from '../types/options';
import {
  computeExpiryPnlAtSpot,
  computeStrategyMetrics,
  computeTargetPnlAtSpot,
  getATMStrike,
} from './strategyMath';

export interface SuggestedTrade {
  id: string;
  name: string;
  outlook: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  tag: string;
  rationale: string;
  legs: StrategyLeg[];
  metrics: StrategyMetrics;
  pnlAtTarget: number;
  expiryPnlAtTarget: number;
}

function findNearestRow(chain: OptionChainRow[], targetStrike: number): OptionChainRow {
  return (
    chain.find((r) => r.strike === targetStrike) ||
    chain.reduce((prev, curr) =>
      Math.abs(curr.strike - targetStrike) < Math.abs(prev.strike - targetStrike)
        ? curr
        : prev
    )
  );
}

function getStrikeStep(chain: OptionChainRow[], symbol: string): number {
  if (chain.length >= 2) {
    const sorted = [...chain].sort((a, b) => a.strike - b.strike);
    const diff = sorted[1].strike - sorted[0].strike;
    if (diff > 0) return diff;
  }
  if (symbol === 'BANKNIFTY') return 100;
  if (symbol === 'MIDCPNIFTY') return 25;
  return 50;
}

function makeLeg(
  prefix: string,
  idx: number,
  symbol: string,
  expiryId: string,
  side: 'BUY' | 'SELL',
  type: 'CE' | 'PE',
  row: OptionChainRow
): StrategyLeg {
  return {
    id: `${prefix}-${idx}-${row.strike}-${type}`,
    symbol,
    side,
    type,
    strike: row.strike,
    expiry: expiryId,
    lots: 1,
    entryPrice: type === 'CE' ? row.call.ltp : row.put.ltp,
    enabled: true,
  };
}

export function generateWizardStrategies(
  chain: OptionChainRow[],
  spot: number,
  targetSpot: number,
  targetExpiry: ExpiryOption,
  daysPassed: number,
  symbol: string,
  expiries: ExpiryOption[]
): SuggestedTrade[] {
  if (chain.length === 0) return [];

  const step = getStrikeStep(chain, symbol);
  const atm = getATMStrike(spot, chain);
  const targetStrike = getATMStrike(targetSpot, chain);
  const pctMove = spot > 0 ? ((targetSpot - spot) / spot) * 100 : 0;

  const outlook: 'BULLISH' | 'BEARISH' | 'NEUTRAL' =
    pctMove > 0.35 ? 'BULLISH' : pctMove < -0.35 ? 'BEARISH' : 'NEUTRAL';

  const candidates: Array<{
    id: string;
    name: string;
    tag: string;
    rationale: string;
    legs: StrategyLeg[];
  }> = [];

  if (outlook === 'BULLISH') {
    const rAtm = findNearestRow(chain, atm);
    const rTarget = findNearestRow(
      chain,
      Math.max(atm + step * 2, targetStrike)
    );
    const rWide = findNearestRow(chain, Math.max(atm + step * 4, targetStrike + step));
    const rPutShort = findNearestRow(chain, atm);
    const rPutLong = findNearestRow(chain, atm - step * 3);

    candidates.push({
      id: 'wiz-bull-call',
      name: 'Bull Call Spread',
      tag: 'Defined Risk',
      rationale: `Buy ${rAtm.strike} CE & sell ${rTarget.strike} CE to cap debit near your ${targetSpot.toFixed(0)} target.`,
      legs: [
        makeLeg('wiz-bc', 1, symbol, targetExpiry.id, 'BUY', 'CE', rAtm),
        makeLeg('wiz-bc', 2, symbol, targetExpiry.id, 'SELL', 'CE', rTarget),
      ],
    });

    candidates.push({
      id: 'wiz-bull-put',
      name: 'Bull Put Credit Spread',
      tag: 'High POP',
      rationale: `Collect theta credit if ${symbol} stays above ${rPutShort.strike} through expiry.`,
      legs: [
        makeLeg('wiz-bp', 1, symbol, targetExpiry.id, 'SELL', 'PE', rPutShort),
        makeLeg('wiz-bp', 2, symbol, targetExpiry.id, 'BUY', 'PE', rPutLong),
      ],
    });

    candidates.push({
      id: 'wiz-call-ratio-fly',
      name: 'Call Butterfly',
      tag: 'Pin Target',
      rationale: `Low-cost butterfly centered near ${rTarget.strike} for a sharp expiry finish.`,
      legs: [
        makeLeg('wiz-cf', 1, symbol, targetExpiry.id, 'BUY', 'CE', rAtm),
        { ...makeLeg('wiz-cf', 2, symbol, targetExpiry.id, 'SELL', 'CE', rTarget), lots: 2 },
        makeLeg('wiz-cf', 3, symbol, targetExpiry.id, 'BUY', 'CE', rWide),
      ],
    });

    candidates.push({
      id: 'wiz-long-call',
      name: 'Long Call (ATM)',
      tag: 'Uncapped Upside',
      rationale: `Pure directional call for a strong breakout beyond ${rTarget.strike}.`,
      legs: [makeLeg('wiz-lc', 1, symbol, targetExpiry.id, 'BUY', 'CE', rAtm)],
    });
  } else if (outlook === 'BEARISH') {
    const rAtm = findNearestRow(chain, atm);
    const rTarget = findNearestRow(
      chain,
      Math.min(atm - step * 2, targetStrike)
    );
    const rWide = findNearestRow(chain, Math.min(atm - step * 4, targetStrike - step));
    const rCallShort = findNearestRow(chain, atm);
    const rCallLong = findNearestRow(chain, atm + step * 3);

    candidates.push({
      id: 'wiz-bear-put',
      name: 'Bear Put Spread',
      tag: 'Defined Risk',
      rationale: `Buy ${rAtm.strike} PE & sell ${rTarget.strike} PE for lower cost toward ${targetSpot.toFixed(0)}.`,
      legs: [
        makeLeg('wiz-bp', 1, symbol, targetExpiry.id, 'BUY', 'PE', rAtm),
        makeLeg('wiz-bp', 2, symbol, targetExpiry.id, 'SELL', 'PE', rTarget),
      ],
    });

    candidates.push({
      id: 'wiz-bear-call',
      name: 'Bear Call Credit Spread',
      tag: 'High POP',
      rationale: `Sell ${rCallShort.strike} CE capped by ${rCallLong.strike} CE to profit from downside or flat drift.`,
      legs: [
        makeLeg('wiz-bc', 1, symbol, targetExpiry.id, 'SELL', 'CE', rCallShort),
        makeLeg('wiz-bc', 2, symbol, targetExpiry.id, 'BUY', 'CE', rCallLong),
      ],
    });

    candidates.push({
      id: 'wiz-put-fly',
      name: 'Put Butterfly',
      tag: 'Pin Target',
      rationale: `Targets maximum payoff if ${symbol} settles near ${rTarget.strike}.`,
      legs: [
        makeLeg('wiz-pf', 1, symbol, targetExpiry.id, 'BUY', 'PE', rAtm),
        { ...makeLeg('wiz-pf', 2, symbol, targetExpiry.id, 'SELL', 'PE', rTarget), lots: 2 },
        makeLeg('wiz-pf', 3, symbol, targetExpiry.id, 'BUY', 'PE', rWide),
      ],
    });

    candidates.push({
      id: 'wiz-long-put',
      name: 'Long Put (ATM)',
      tag: 'High Convexity',
      rationale: `Direct downside exposure with risk limited strictly to premium paid.`,
      legs: [makeLeg('wiz-lp', 1, symbol, targetExpiry.id, 'BUY', 'PE', rAtm)],
    });
  } else {
    const rCenter = findNearestRow(chain, targetStrike);
    const rShortCall = findNearestRow(chain, targetStrike + step * 2);
    const rLongCall = findNearestRow(chain, targetStrike + step * 4);
    const rShortPut = findNearestRow(chain, targetStrike - step * 2);
    const rLongPut = findNearestRow(chain, targetStrike - step * 4);

    candidates.push({
      id: 'wiz-iron-condor',
      name: 'Iron Condor',
      tag: 'High POP',
      rationale: `Profits if ${symbol} stays inside ${rShortPut.strike}–${rShortCall.strike} by expiry.`,
      legs: [
        makeLeg('wiz-ic', 1, symbol, targetExpiry.id, 'SELL', 'CE', rShortCall),
        makeLeg('wiz-ic', 2, symbol, targetExpiry.id, 'BUY', 'CE', rLongCall),
        makeLeg('wiz-ic', 3, symbol, targetExpiry.id, 'SELL', 'PE', rShortPut),
        makeLeg('wiz-ic', 4, symbol, targetExpiry.id, 'BUY', 'PE', rLongPut),
      ],
    });

    candidates.push({
      id: 'wiz-iron-fly',
      name: 'Iron Butterfly',
      tag: 'Max Theta',
      rationale: `Centered at ${rCenter.strike} with wings at ±${step * 3} pts for defined risk.`,
      legs: [
        makeLeg('wiz-if', 1, symbol, targetExpiry.id, 'SELL', 'CE', rCenter),
        makeLeg('wiz-if', 2, symbol, targetExpiry.id, 'SELL', 'PE', rCenter),
        makeLeg('wiz-if', 3, symbol, targetExpiry.id, 'BUY', 'CE', findNearestRow(chain, targetStrike + step * 3)),
        makeLeg('wiz-if', 4, symbol, targetExpiry.id, 'BUY', 'PE', findNearestRow(chain, targetStrike - step * 3)),
      ],
    });

    candidates.push({
      id: 'wiz-short-strangle',
      name: 'Short Strangle',
      tag: 'Theta Decay',
      rationale: `Wide range-bound theta collector between ${rShortPut.strike} and ${rShortCall.strike}.`,
      legs: [
        makeLeg('wiz-ss', 1, symbol, targetExpiry.id, 'SELL', 'CE', rShortCall),
        makeLeg('wiz-ss', 2, symbol, targetExpiry.id, 'SELL', 'PE', rShortPut),
      ],
    });
  }

  return candidates
    .map((c) => {
      const metrics = computeStrategyMetrics(
        c.legs,
        chain,
        spot,
        targetExpiry.daysToExpiry,
        expiries
      );
      const pnlAtTarget = computeTargetPnlAtSpot(
        targetSpot,
        c.legs,
        chain,
        daysPassed,
        targetExpiry.daysToExpiry,
        0,
        expiries,
        spot
      );
      const expiryPnlAtTarget = computeExpiryPnlAtSpot(targetSpot, c.legs);
      return {
        id: c.id,
        name: c.name,
        outlook,
        tag: c.tag,
        rationale: c.rationale,
        legs: c.legs,
        metrics,
        pnlAtTarget,
        expiryPnlAtTarget,
      };
    })
    .sort((a, b) => {
      // Rank by favorable target P&L blended with POP
      const scoreA = a.expiryPnlAtTarget * 0.02 + a.metrics.pop;
      const scoreB = b.expiryPnlAtTarget * 0.02 + b.metrics.pop;
      return scoreB - scoreA;
    });
}

export function generateEasyOptionsStrategies(
  direction: 'UP' | 'DOWN' | 'SIDEWAYS',
  chain: OptionChainRow[],
  spot: number,
  expiry: ExpiryOption,
  symbol: string,
  expiries: ExpiryOption[]
): SuggestedTrade[] {
  const step = getStrikeStep(chain, symbol);
  const targetOffset =
    direction === 'UP' ? step * 3 : direction === 'DOWN' ? -step * 3 : 0;
  return generateWizardStrategies(
    chain,
    spot,
    spot + targetOffset,
    expiry,
    0,
    symbol,
    expiries
  ).filter((s) => s.metrics.maxLoss !== 'UNLIMITED');
}
