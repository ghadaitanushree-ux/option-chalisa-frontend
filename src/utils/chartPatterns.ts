import { CandleBar } from './chartEngine';

export type ChartPatternKind = 'W_PATTERN' | 'M_PATTERN' | 'RECENT_SWINGS';

export interface PatternSwingPoint {
  index: number;
  timeSec: number;
  timeKey?: string;
  price: number;
  role: 'PEAK' | 'TROUGH' | 'NECK' | 'BREAKOUT';
  label?: string;
}

export interface DetectedChartPattern {
  kind: ChartPatternKind;
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confirmed: boolean;
  points: PatternSwingPoint[];
  necklinePrice?: number;
  necklineStartIndex?: number;
  necklineEndIndex?: number;
  title: string;
  levelLabel?: string;
}

export interface AutoTrendAnchor {
  index: number;
  timeSec: number;
  timeKey: string;
  price: number;
  kind: 'HIGH' | 'LOW';
}

export interface AutoTrendlineSegment {
  kind: 'RESISTANCE' | 'SUPPORT';
  start: AutoTrendAnchor;
  anchor2: AutoTrendAnchor;
  endIndex: number;
  endTimeSec: number;
  endTimeKey: string;
  endPrice: number;
  slopePerBar: number;
}

export interface AutoTrendChannel {
  resistance: AutoTrendlineSegment | null;
  support: AutoTrendlineSegment | null;
  direction: 'UP' | 'DOWN' | 'SIDEWAYS';
}

interface RawPivot {
  index: number;
  timeSec: number;
  timeKey: string;
  price: number;
  kind: 'PEAK' | 'TROUGH';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function runZigZag(
  bars: CandleBar[],
  fromIdx: number,
  toIdx: number,
  reversalAbs: number
): RawPivot[] {
  const pivots: RawPivot[] = [];
  if (toIdx - fromIdx < 2) return pivots;

  let trend: 1 | -1 | 0 = 0;
  let highPrice = bars[fromIdx].high;
  let highIdx = fromIdx;
  let lowPrice = bars[fromIdx].low;
  let lowIdx = fromIdx;

  for (let i = fromIdx + 1; i <= toIdx; i++) {
    const b = bars[i];
    if (trend === 0) {
      if (b.high > highPrice) {
        highPrice = b.high;
        highIdx = i;
      }
      if (b.low < lowPrice) {
        lowPrice = b.low;
        lowIdx = i;
      }

      const upMove = b.high - lowPrice;
      const downMove = highPrice - b.low;

      if (upMove >= reversalAbs && upMove >= downMove) {
        pivots.push({
          index: lowIdx,
          timeSec: bars[lowIdx].timeSec,
          timeKey: bars[lowIdx].timeKey,
          price: bars[lowIdx].low,
          kind: 'TROUGH',
        });
        trend = 1;
        highPrice = b.high;
        highIdx = i;
      } else if (downMove >= reversalAbs) {
        pivots.push({
          index: highIdx,
          timeSec: bars[highIdx].timeSec,
          timeKey: bars[highIdx].timeKey,
          price: bars[highIdx].high,
          kind: 'PEAK',
        });
        trend = -1;
        lowPrice = b.low;
        lowIdx = i;
      }
    } else if (trend === 1) {
      if (b.high >= highPrice) {
        highPrice = b.high;
        highIdx = i;
      } else if (highPrice - b.low >= reversalAbs) {
        pivots.push({
          index: highIdx,
          timeSec: bars[highIdx].timeSec,
          timeKey: bars[highIdx].timeKey,
          price: bars[highIdx].high,
          kind: 'PEAK',
        });
        trend = -1;
        lowPrice = b.low;
        lowIdx = i;
      }
    } else {
      if (b.low <= lowPrice) {
        lowPrice = b.low;
        lowIdx = i;
      } else if (b.high - lowPrice >= reversalAbs) {
        pivots.push({
          index: lowIdx,
          timeSec: bars[lowIdx].timeSec,
          timeKey: bars[lowIdx].timeKey,
          price: bars[lowIdx].low,
          kind: 'TROUGH',
        });
        trend = 1;
        highPrice = b.high;
        highIdx = i;
      }
    }
  }

  if (trend === 1) {
    const last = pivots[pivots.length - 1];
    if (!last || highIdx > last.index) {
      pivots.push({
        index: highIdx,
        timeSec: bars[highIdx].timeSec,
        timeKey: bars[highIdx].timeKey,
        price: bars[highIdx].high,
        kind: 'PEAK',
      });
    }
  } else if (trend === -1) {
    const last = pivots[pivots.length - 1];
    if (!last || lowIdx > last.index) {
      pivots.push({
        index: lowIdx,
        timeSec: bars[lowIdx].timeSec,
        timeKey: bars[lowIdx].timeKey,
        price: bars[lowIdx].low,
        kind: 'TROUGH',
      });
    }
  }

  return pivots;
}

function findHighestBarBetween(
  bars: CandleBar[],
  startIdx: number,
  endIdx: number
): { index: number; price: number; timeSec: number; timeKey: string } {
  let bestIdx = startIdx;
  let bestPrice = bars[startIdx].high;
  for (let i = startIdx + 1; i <= endIdx; i++) {
    if (bars[i].high >= bestPrice) {
      bestPrice = bars[i].high;
      bestIdx = i;
    }
  }
  return {
    index: bestIdx,
    price: bars[bestIdx].high,
    timeSec: bars[bestIdx].timeSec,
    timeKey: bars[bestIdx].timeKey,
  };
}

function findLowestBarBetween(
  bars: CandleBar[],
  startIdx: number,
  endIdx: number
): { index: number; price: number; timeSec: number; timeKey: string } {
  let bestIdx = startIdx;
  let bestPrice = bars[startIdx].low;
  for (let i = startIdx + 1; i <= endIdx; i++) {
    if (bars[i].low <= bestPrice) {
      bestPrice = bars[i].low;
      bestIdx = i;
    }
  }
  return {
    index: bestIdx,
    price: bars[bestIdx].low,
    timeSec: bars[bestIdx].timeSec,
    timeKey: bars[bestIdx].timeKey,
  };
}

function measureWindowStats(
  bars: CandleBar[],
  fromIdx: number,
  toIdx: number
): { span: number; avgRange: number; minLow: number; maxHigh: number } {
  let maxH = -Infinity;
  let minL = Infinity;
  let rangeSum = 0;
  let count = 0;
  for (let i = fromIdx; i <= toIdx; i++) {
    const b = bars[i];
    if (b.high > maxH) maxH = b.high;
    if (b.low < minL) minL = b.low;
    rangeSum += Math.max(0, b.high - b.low);
    count++;
  }
  return {
    span: Math.max(0, maxH - minL),
    avgRange: count > 0 ? rangeSum / count : 0,
    minLow: Number.isFinite(minL) ? minL : 0,
    maxHigh: Number.isFinite(maxH) ? maxH : 0,
  };
}

function findNoGapLeftBound(
  bars: CandleBar[],
  earliestIdx: number,
  pivotIdx: number,
  avgRange: number
): number {
  let bound = pivotIdx;
  const maxGap = Math.max(avgRange * 4, bars[pivotIdx].close * 0.018);
  for (let k = pivotIdx - 1; k >= earliestIdx; k--) {
    const gap = Math.abs(bars[k + 1].open - bars[k].close);
    const barJump = Math.abs(bars[k + 1].low - bars[k].high);
    if (gap > maxGap && barJump > maxGap * 0.6) {
      break;
    }
    bound = k;
  }
  return bound;
}

interface PatternCandidate {
  endIndex: number;
  spanBars: number;
  confirmed: boolean;
  proximityRatio: number;
  pattern: DetectedChartPattern;
}

const MAX_BREAKOUT_BARS_AGO = 5;
const MAX_NECKLINE_PROXIMITY_PCT = 0.02;

function evaluateWFromPivots(
  bars: CandleBar[],
  pivots: RawPivot[],
  winStart: number,
  winEnd: number,
  leftLookbackFloor: number,
  avgRange: number
): PatternCandidate | null {
  const sliceLen = winEnd - winStart + 1;
  const recentAnchorFloor = winStart + Math.floor(sliceLen * 0.25);

  for (let i = pivots.length - 1; i >= 2; i--) {
    const rawBtm2 = pivots[i];
    if (rawBtm2.kind !== 'TROUGH') continue;
    if (rawBtm2.index < recentAnchorFloor) continue;

    const rawNeck = pivots[i - 1];
    const rawBtm1 = pivots[i - 2];
    if (rawNeck.kind !== 'PEAK' || rawBtm1.kind !== 'TROUGH') continue;
    if (rawBtm2.index - rawBtm1.index < 4) continue;
    if (rawBtm2.index - rawBtm1.index > 46) continue;

    const exactNeck = findHighestBarBetween(
      bars,
      rawBtm1.index + 1,
      rawBtm2.index - 1
    );
    const exactBtm1 = findLowestBarBetween(
      bars,
      Math.max(winStart, rawBtm1.index - 2),
      Math.min(exactNeck.index - 1, rawBtm1.index + 2)
    );
    const exactBtm2 = findLowestBarBetween(
      bars,
      Math.max(exactNeck.index + 1, rawBtm2.index - 2),
      Math.min(winEnd, rawBtm2.index + 2)
    );

    if (exactBtm2.index <= exactNeck.index || exactNeck.index <= exactBtm1.index) {
      continue;
    }

    const neckRise = exactNeck.price - Math.max(exactBtm1.price, exactBtm2.price);
    if (neckRise < Math.max(exactNeck.price * 0.002, avgRange * 1.35)) {
      continue;
    }

    const avgBtm = Math.max((exactBtm1.price + exactBtm2.price) * 0.5, 1e-6);
    const btmDiffPct = Math.abs(exactBtm2.price - exactBtm1.price) / avgBtm;
    const isHigherLow =
      exactBtm2.price >= exactBtm1.price * 0.992 &&
      exactBtm2.price <= exactBtm1.price + neckRise * 0.35;

    if (btmDiffPct > 0.025 && !isHigherLow) continue;

    const rawLeftStart = Math.max(leftLookbackFloor, exactBtm1.index - 16);
    const leftSearchStart = findNoGapLeftBound(
      bars,
      rawLeftStart,
      exactBtm1.index,
      avgRange
    );
    if (exactBtm1.index <= leftSearchStart) continue;

    let leftHigh: { index: number; price: number; timeSec: number; timeKey: string };
    if (
      i >= 3 &&
      pivots[i - 3].kind === 'PEAK' &&
      pivots[i - 3].index >= leftSearchStart &&
      pivots[i - 3].index < exactBtm1.index
    ) {
      const p0 = pivots[i - 3];
      leftHigh = findHighestBarBetween(
        bars,
        Math.max(leftSearchStart, p0.index - 2),
        Math.min(exactBtm1.index - 1, p0.index + 2)
      );
    } else {
      leftHigh = findHighestBarBetween(bars, leftSearchStart, exactBtm1.index - 1);
    }

    const leftDrop = leftHigh.price - exactBtm1.price;
    if (leftDrop < neckRise * 0.6) continue;

    const minValidBottom = Math.min(exactBtm1.price, exactBtm2.price);
    const currentClose = bars[winEnd].close;
    if (currentClose < minValidBottom * 0.995) continue;

    let breakoutBarIdx = -1;
    for (let k = exactBtm2.index + 1; k <= winEnd; k++) {
      if (bars[k].high >= exactNeck.price || bars[k].close >= exactNeck.price) {
        breakoutBarIdx = k;
        break;
      }
    }

    const distToNeckPct = Math.abs(currentClose - exactNeck.price) / exactNeck.price;
    let confirmed = false;
    let endPt: PatternSwingPoint | null = null;

    if (breakoutBarIdx > exactBtm2.index) {
      const barsSinceBreakout = winEnd - breakoutBarIdx;
      if (barsSinceBreakout > MAX_BREAKOUT_BARS_AGO) continue;
      if (distToNeckPct > MAX_NECKLINE_PROXIMITY_PCT) continue;
      if (currentClose < exactNeck.price * 0.985) continue;

      const bBar = bars[breakoutBarIdx];
      confirmed = true;
      endPt = {
        index: breakoutBarIdx,
        timeSec: bBar.timeSec,
        timeKey: bBar.timeKey,
        price: clamp(exactNeck.price, bBar.low, bBar.high),
        role: 'BREAKOUT',
        label: 'Breakout',
      };
    } else if (exactBtm2.index < winEnd) {
      if (winEnd - exactBtm2.index > 16) continue;
      if (currentClose <= exactBtm2.price) continue;
      const gapBelowNeckPct = (exactNeck.price - currentClose) / exactNeck.price;
      if (gapBelowNeckPct < 0 || gapBelowNeckPct > MAX_NECKLINE_PROXIMITY_PCT) {
        continue;
      }

      const endBar = bars[winEnd];
      endPt = {
        index: winEnd,
        timeSec: endBar.timeSec,
        timeKey: endBar.timeKey,
        price: clamp(currentClose, endBar.low, endBar.high),
        role: 'BREAKOUT',
        label: 'Breakout?',
      };
    }

    if (!endPt) continue;
    if (endPt.index - leftHigh.index > 60) continue;

    const points: PatternSwingPoint[] = [
      {
        index: leftHigh.index,
        timeSec: leftHigh.timeSec,
        timeKey: leftHigh.timeKey,
        price: leftHigh.price,
        role: 'PEAK',
        label: 'Left High',
      },
      {
        index: exactBtm1.index,
        timeSec: exactBtm1.timeSec,
        timeKey: exactBtm1.timeKey,
        price: exactBtm1.price,
        role: 'TROUGH',
        label: 'Btm 1',
      },
      {
        index: exactNeck.index,
        timeSec: exactNeck.timeSec,
        timeKey: exactNeck.timeKey,
        price: exactNeck.price,
        role: 'NECK',
        label: 'Neckline',
      },
      {
        index: exactBtm2.index,
        timeSec: exactBtm2.timeSec,
        timeKey: exactBtm2.timeKey,
        price: exactBtm2.price,
        role: 'TROUGH',
        label: 'Btm 2',
      },
      endPt,
    ];

    return {
      endIndex: endPt.index,
      spanBars: endPt.index - leftHigh.index,
      confirmed,
      proximityRatio: distToNeckPct,
      pattern: {
        kind: 'W_PATTERN',
        bias: 'BULLISH',
        confirmed,
        points,
        necklinePrice: exactNeck.price,
        necklineStartIndex: exactNeck.index,
        necklineEndIndex: endPt.index,
        title: confirmed ? 'W Breakout' : 'W Neckline',
        levelLabel: confirmed ? 'W Breakout' : 'W Neckline',
      },
    };
  }

  return null;
}

function evaluateMFromPivots(
  bars: CandleBar[],
  pivots: RawPivot[],
  winStart: number,
  winEnd: number,
  leftLookbackFloor: number,
  avgRange: number
): PatternCandidate | null {
  const sliceLen = winEnd - winStart + 1;
  const recentAnchorFloor = winStart + Math.floor(sliceLen * 0.25);

  for (let i = pivots.length - 1; i >= 2; i--) {
    const rawTop2 = pivots[i];
    if (rawTop2.kind !== 'PEAK') continue;
    if (rawTop2.index < recentAnchorFloor) continue;

    const rawNeck = pivots[i - 1];
    const rawTop1 = pivots[i - 2];
    if (rawNeck.kind !== 'TROUGH' || rawTop1.kind !== 'PEAK') continue;
    if (rawTop2.index - rawTop1.index < 4) continue;
    if (rawTop2.index - rawTop1.index > 46) continue;

    const exactNeck = findLowestBarBetween(
      bars,
      rawTop1.index + 1,
      rawTop2.index - 1
    );
    const exactTop1 = findHighestBarBetween(
      bars,
      Math.max(winStart, rawTop1.index - 2),
      Math.min(exactNeck.index - 1, rawTop1.index + 2)
    );
    const exactTop2 = findHighestBarBetween(
      bars,
      Math.max(exactNeck.index + 1, rawTop2.index - 2),
      Math.min(winEnd, rawTop2.index + 2)
    );

    if (exactTop2.index <= exactNeck.index || exactNeck.index <= exactTop1.index) {
      continue;
    }

    const neckDepth = Math.min(exactTop1.price, exactTop2.price) - exactNeck.price;
    if (neckDepth < Math.max(exactNeck.price * 0.002, avgRange * 1.35)) {
      continue;
    }

    const avgTop = Math.max((exactTop1.price + exactTop2.price) * 0.5, 1e-6);
    const topDiffPct = Math.abs(exactTop2.price - exactTop1.price) / avgTop;
    const isLowerHigh =
      exactTop2.price <= exactTop1.price * 1.008 &&
      exactTop2.price >= exactTop1.price - neckDepth * 0.35;

    if (topDiffPct > 0.025 && !isLowerHigh) continue;

    const rawLeftStart = Math.max(leftLookbackFloor, exactTop1.index - 16);
    const leftSearchStart = findNoGapLeftBound(
      bars,
      rawLeftStart,
      exactTop1.index,
      avgRange
    );
    if (exactTop1.index <= leftSearchStart) continue;

    let leftLow: { index: number; price: number; timeSec: number; timeKey: string };
    if (
      i >= 3 &&
      pivots[i - 3].kind === 'TROUGH' &&
      pivots[i - 3].index >= leftSearchStart &&
      pivots[i - 3].index < exactTop1.index
    ) {
      const l0 = pivots[i - 3];
      leftLow = findLowestBarBetween(
        bars,
        Math.max(leftSearchStart, l0.index - 2),
        Math.min(exactTop1.index - 1, l0.index + 2)
      );
    } else {
      leftLow = findLowestBarBetween(bars, leftSearchStart, exactTop1.index - 1);
    }

    const leftRally = exactTop1.price - leftLow.price;
    if (leftRally < neckDepth * 0.6) continue;

    const maxValidTop = Math.max(exactTop1.price, exactTop2.price);
    const currentClose = bars[winEnd].close;
    if (currentClose > maxValidTop * 1.005) continue;

    let breakdownBarIdx = -1;
    for (let k = exactTop2.index + 1; k <= winEnd; k++) {
      if (bars[k].low <= exactNeck.price || bars[k].close <= exactNeck.price) {
        breakdownBarIdx = k;
        break;
      }
    }

    const distToNeckPct = Math.abs(currentClose - exactNeck.price) / exactNeck.price;
    let confirmed = false;
    let endPt: PatternSwingPoint | null = null;

    if (breakdownBarIdx > exactTop2.index) {
      const barsSinceBreak = winEnd - breakdownBarIdx;
      if (barsSinceBreak > MAX_BREAKOUT_BARS_AGO) continue;
      if (distToNeckPct > MAX_NECKLINE_PROXIMITY_PCT) continue;
      if (currentClose > exactNeck.price * 1.015) continue;

      const bBar = bars[breakdownBarIdx];
      confirmed = true;
      endPt = {
        index: breakdownBarIdx,
        timeSec: bBar.timeSec,
        timeKey: bBar.timeKey,
        price: clamp(exactNeck.price, bBar.low, bBar.high),
        role: 'BREAKOUT',
        label: 'Breakdown',
      };
    } else if (exactTop2.index < winEnd) {
      if (winEnd - exactTop2.index > 16) continue;
      if (currentClose >= exactTop2.price) continue;
      const gapAboveNeckPct = (currentClose - exactNeck.price) / exactNeck.price;
      if (gapAboveNeckPct < 0 || gapAboveNeckPct > MAX_NECKLINE_PROXIMITY_PCT) {
        continue;
      }

      const endBar = bars[winEnd];
      endPt = {
        index: winEnd,
        timeSec: endBar.timeSec,
        timeKey: endBar.timeKey,
        price: clamp(currentClose, endBar.low, endBar.high),
        role: 'BREAKOUT',
        label: 'Breakdown?',
      };
    }

    if (!endPt) continue;
    if (endPt.index - leftLow.index > 60) continue;

    const points: PatternSwingPoint[] = [
      {
        index: leftLow.index,
        timeSec: leftLow.timeSec,
        timeKey: leftLow.timeKey,
        price: leftLow.price,
        role: 'TROUGH',
        label: 'Left Low',
      },
      {
        index: exactTop1.index,
        timeSec: exactTop1.timeSec,
        timeKey: exactTop1.timeKey,
        price: exactTop1.price,
        role: 'PEAK',
        label: 'Top 1',
      },
      {
        index: exactNeck.index,
        timeSec: exactNeck.timeSec,
        timeKey: exactNeck.timeKey,
        price: exactNeck.price,
        role: 'NECK',
        label: 'Neckline',
      },
      {
        index: exactTop2.index,
        timeSec: exactTop2.timeSec,
        timeKey: exactTop2.timeKey,
        price: exactTop2.price,
        role: 'PEAK',
        label: 'Top 2',
      },
      endPt,
    ];

    return {
      endIndex: endPt.index,
      spanBars: endPt.index - leftLow.index,
      confirmed,
      proximityRatio: distToNeckPct,
      pattern: {
        kind: 'M_PATTERN',
        bias: 'BEARISH',
        confirmed,
        points,
        necklinePrice: exactNeck.price,
        necklineStartIndex: exactNeck.index,
        necklineEndIndex: endPt.index,
        title: confirmed ? 'M Breakdown' : 'M Neckline',
        levelLabel: confirmed ? 'M Breakdown' : 'M Neckline',
      },
    };
  }

  return null;
}

function resolveWindowBounds(
  bars: CandleBar[],
  visibleRange?: { from: number; to: number } | null
): { visStart: number; winEnd: number } | null {
  if (!Array.isArray(bars) || bars.length < 6) return null;
  const maxIdx = bars.length - 1;
  let winEnd = maxIdx;
  let visStart = Math.max(0, maxIdx - 69);

  if (
    visibleRange &&
    Number.isFinite(visibleRange.from) &&
    Number.isFinite(visibleRange.to)
  ) {
    winEnd = clamp(Math.ceil(visibleRange.to), 0, maxIdx);
    const rawFrom = clamp(Math.floor(visibleRange.from), 0, winEnd);
    if (winEnd - rawFrom >= 8) {
      visStart = Math.max(rawFrom, winEnd - 69);
    } else {
      visStart = Math.max(0, winEnd - Math.min(49, winEnd));
    }
  }

  if (winEnd - visStart < 5) {
    visStart = Math.max(0, winEnd - Math.min(18, winEnd));
  }
  if (winEnd - visStart < 5) return null;
  return { visStart, winEnd };
}

function collectAdaptivePivots(
  bars: CandleBar[],
  startIdx: number,
  endIdx: number,
  minPivots = 3
): { pivots: RawPivot[]; span: number; avgRange: number; minLow: number; maxHigh: number } {
  const stats = measureWindowStats(bars, startIdx, endIdx);
  if (stats.span <= 0) {
    return { pivots: [], ...stats };
  }

  const ratios = [0.16, 0.115, 0.075, 0.045];
  let bestPivots: RawPivot[] = [];
  for (const r of ratios) {
    const revAbs = Math.max(stats.span * r, stats.avgRange * (r * 9));
    const p = runZigZag(bars, startIdx, endIdx, revAbs);
    if (p.length > bestPivots.length) {
      bestPivots = p;
    }
    if (p.length >= minPivots) {
      return { pivots: p, ...stats };
    }
  }

  return { pivots: bestPivots, ...stats };
}

function buildRecentSwingPointsOnly(
  bars: CandleBar[],
  visStart: number,
  winEnd: number
): DetectedChartPattern | null {
  const recentStart = Math.max(visStart, winEnd - 44);
  if (winEnd - recentStart < 5) return null;

  const { pivots } = collectAdaptivePivots(bars, recentStart, winEnd, 3);
  if (pivots.length < 2) return null;

  const minBarGap = winEnd - recentStart >= 15 ? 3 : 2;
  const spacedPivots: RawPivot[] = [];
  for (const p of pivots) {
    const prev = spacedPivots[spacedPivots.length - 1];
    if (!prev) {
      spacedPivots.push(p);
      continue;
    }
    if (p.kind === prev.kind) {
      const replace =
        (p.kind === 'PEAK' && p.price > prev.price) ||
        (p.kind === 'TROUGH' && p.price < prev.price);
      if (replace) spacedPivots[spacedPivots.length - 1] = p;
      continue;
    }
    if (p.index - prev.index >= minBarGap) {
      spacedPivots.push(p);
    }
  }

  const recentPivots = (spacedPivots.length >= 2 ? spacedPivots : pivots).slice(
    -5
  );
  const points: PatternSwingPoint[] = recentPivots.map((p) => {
    const exactBar = bars[p.index];
    return {
      index: p.index,
      timeSec: exactBar.timeSec,
      timeKey: exactBar.timeKey,
      price: p.kind === 'PEAK' ? exactBar.high : exactBar.low,
      role: p.kind,
      label: p.kind === 'PEAK' ? 'H' : 'L',
    };
  });

  return {
    kind: 'RECENT_SWINGS',
    bias: 'NEUTRAL',
    confirmed: false,
    points,
    title: 'Recent Swings',
  };
}

export function detectChartSwingPattern(
  bars: CandleBar[],
  visibleRange?: { from: number; to: number } | null
): DetectedChartPattern | null {
  const bounds = resolveWindowBounds(bars, visibleRange);
  if (!bounds) return null;
  const { visStart, winEnd } = bounds;

  const subWindows = [Math.max(visStart, winEnd - 34), visStart];
  const uniqueStarts = Array.from(new Set(subWindows)).filter(
    (s) => winEnd - s >= 6
  );

  const candidates: PatternCandidate[] = [];

  for (const wStart of uniqueStarts) {
    const { span: wSpan, avgRange } = measureWindowStats(bars, wStart, winEnd);
    if (wSpan <= 0) continue;

    const reversalThresholds = [
      Math.max(avgRange * 2.0, bars[winEnd].close * 0.002),
      Math.max(avgRange * 3.2, wSpan * 0.05),
      Math.max(avgRange * 4.5, wSpan * 0.08),
      Math.max(avgRange * 6.0, wSpan * 0.115),
    ];

    for (const revAbs of reversalThresholds) {
      const pivots = runZigZag(bars, wStart, winEnd, revAbs);
      if (pivots.length < 3) continue;

      const wCand = evaluateWFromPivots(
        bars,
        pivots,
        wStart,
        winEnd,
        visStart,
        avgRange
      );
      if (wCand) candidates.push(wCand);

      const mCand = evaluateMFromPivots(
        bars,
        pivots,
        wStart,
        winEnd,
        visStart,
        avgRange
      );
      if (mCand) candidates.push(mCand);
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => {
      if (a.confirmed !== b.confirmed) return a.confirmed ? -1 : 1;
      if (b.endIndex !== a.endIndex) return b.endIndex - a.endIndex;
      if (a.proximityRatio !== b.proximityRatio) {
        return a.proximityRatio - b.proximityRatio;
      }
      return a.spanBars - b.spanBars;
    });
    return candidates[0].pattern;
  }

  return buildRecentSwingPointsOnly(bars, visStart, winEnd);
}

function refineSwingTrendPair(
  bars: CandleBar[],
  pA: RawPivot,
  pB: RawPivot,
  side: 'HIGH' | 'LOW',
  avgRange: number
): { a: RawPivot; b: RawPivot } {
  let a = pA;
  let b = pB;
  const tol = Math.max(avgRange * 0.35, b.price * 0.0025);

  // Adjust anchors up to 2 passes so intermediate candle extremes do not breach the segment
  for (let pass = 0; pass < 2; pass++) {
    const span = b.index - a.index;
    if (span < 2) break;
    const slope = (b.price - a.price) / span;
    let worstIdx = -1;
    let worstExcess = tol;

    for (let k = a.index + 1; k < b.index; k++) {
      const lineVal = a.price + slope * (k - a.index);
      const excess =
        side === 'HIGH' ? bars[k].high - lineVal : lineVal - bars[k].low;
      if (excess > worstExcess) {
        worstExcess = excess;
        worstIdx = k;
      }
    }

    if (worstIdx < 0) break;
    const bar = bars[worstIdx];
    const snapped: RawPivot = {
      index: worstIdx,
      timeSec: bar.timeSec,
      timeKey: bar.timeKey,
      price: side === 'HIGH' ? bar.high : bar.low,
      kind: side === 'HIGH' ? 'PEAK' : 'TROUGH',
    };

    if (worstIdx - a.index >= b.index - worstIdx && worstIdx - a.index >= 2) {
      b = snapped;
    } else if (b.index - worstIdx >= 2) {
      a = snapped;
    } else {
      break;
    }
  }

  return { a, b };
}

function buildClampedAutoTrendSegment(
  bars: CandleBar[],
  pivotsOfKind: RawPivot[],
  side: 'HIGH' | 'LOW',
  winEnd: number,
  winMinLow: number,
  winMaxHigh: number,
  span: number,
  avgRange: number
): AutoTrendlineSegment | null {
  if (pivotsOfKind.length < 2) return null;

  // Pick the most recent pair separated by at least 3 bars
  const pB = pivotsOfKind[pivotsOfKind.length - 1];
  let pA = pivotsOfKind[pivotsOfKind.length - 2];
  for (let i = pivotsOfKind.length - 2; i >= 0; i--) {
    if (pB.index - pivotsOfKind[i].index >= 3) {
      pA = pivotsOfKind[i];
      break;
    }
  }
  if (pB.index - pA.index < 3) return null;

  const snapToLocalExtreme = (pivot: RawPivot): RawPivot => {
    const minI = Math.max(0, pivot.index - 1);
    const maxI = Math.min(bars.length - 1, pivot.index + 1);
    let bestIdx = pivot.index;
    let bestPrice = side === 'HIGH' ? bars[bestIdx].high : bars[bestIdx].low;
    for (let idx = minI; idx <= maxI; idx++) {
      const candidate = side === 'HIGH' ? bars[idx].high : bars[idx].low;
      if (
        (side === 'HIGH' && candidate > bestPrice) ||
        (side === 'LOW' && candidate < bestPrice)
      ) {
        bestPrice = candidate;
        bestIdx = idx;
      }
    }
    const bar = bars[bestIdx];
    return {
      index: bestIdx,
      timeSec: bar.timeSec,
      timeKey: bar.timeKey,
      price: bestPrice,
      kind: side === 'HIGH' ? 'PEAK' : 'TROUGH',
    };
  };

  const refined = refineSwingTrendPair(
    bars,
    snapToLocalExtreme(pA),
    snapToLocalExtreme(pB),
    side,
    avgRange
  );
  const a = refined.a;
  const b = refined.b;
  const anchorSpan = b.index - a.index;
  if (anchorSpan < 3) return null;

  const startBar = bars[a.index];
  const secondBar = bars[b.index];
  const startPrice = side === 'HIGH' ? startBar.high : startBar.low;
  const secondPrice = side === 'HIGH' ? secondBar.high : secondBar.low;
  const slopePerBar = (secondPrice - startPrice) / anchorSpan;

  // Optionally extend up to recent bars only while staying tight to actual price action
  const maxExtend = Math.min(
    winEnd,
    b.index + Math.max(2, Math.round(anchorSpan * 0.5))
  );
  const priceFloor = winMinLow - Math.max(avgRange * 0.5, span * 0.04);
  const priceCeil = winMaxHigh + Math.max(avgRange * 0.5, span * 0.04);
  const maxDistFromCandle = Math.max(span * 0.35, avgRange * 3.5);

  let endIndex = b.index;
  let endPrice = secondPrice;

  for (let k = b.index + 1; k <= maxExtend; k++) {
    const proj = startPrice + slopePerBar * (k - a.index);
    if (proj < priceFloor || proj > priceCeil) break;
    const bar = bars[k];
    const refPrice = side === 'HIGH' ? bar.high : bar.low;
    if (Math.abs(proj - refPrice) > maxDistFromCandle) break;
    // Stop cleanly if price decisively closed across the trendline
    if (side === 'HIGH' && bar.close > proj + avgRange * 0.9) break;
    if (side === 'LOW' && bar.close < proj - avgRange * 0.9) break;
    endIndex = k;
    endPrice = proj;
  }

  const endBar = bars[endIndex];
  return {
    kind: side === 'HIGH' ? 'RESISTANCE' : 'SUPPORT',
    start: {
      index: a.index,
      timeSec: startBar.timeSec,
      timeKey: startBar.timeKey,
      price: startPrice,
      kind: side,
    },
    anchor2: {
      index: b.index,
      timeSec: secondBar.timeSec,
      timeKey: secondBar.timeKey,
      price: secondPrice,
      kind: side,
    },
    endIndex,
    endTimeSec: endBar.timeSec,
    endTimeKey: endBar.timeKey,
    endPrice,
    slopePerBar,
    };
}

export function detectAutoTrendChannel(
  bars: CandleBar[],
  visibleRange?: { from: number; to: number } | null
): AutoTrendChannel | null {
  const bounds = resolveWindowBounds(bars, visibleRange);
  if (!bounds) return null;
  const { visStart, winEnd } = bounds;
  const scanStart = Math.max(visStart, winEnd - 59);
  if (winEnd - scanStart < 5) return null;

  const { pivots, span, avgRange, minLow, maxHigh } = collectAdaptivePivots(
    bars,
    scanStart,
    winEnd,
    4
  );
  if (pivots.length < 3 || span <= 0) return null;

  const peaks = pivots.filter((p) => p.kind === 'PEAK');
  const troughs = pivots.filter((p) => p.kind === 'TROUGH');

  let resistance = buildClampedAutoTrendSegment(
    bars,
    peaks,
    'HIGH',
    winEnd,
    minLow,
    maxHigh,
    span,
    avgRange
  );
  let support = buildClampedAutoTrendSegment(
    bars,
    troughs,
    'LOW',
    winEnd,
    minLow,
    maxHigh,
    span,
    avgRange
  );

  // Reject crossed/inverted channel lines so trendlines never crisscross over candles
  if (resistance && support) {
    const overlapStart = Math.max(resistance.start.index, support.start.index);
    const overlapEnd = Math.min(resistance.endIndex, support.endIndex);
    if (overlapEnd >= overlapStart) {
      const resAtStart =
        resistance.start.price +
        resistance.slopePerBar * (overlapStart - resistance.start.index);
      const supAtStart =
        support.start.price +
        support.slopePerBar * (overlapStart - support.start.index);
      const resAtEnd =
        resistance.start.price +
        resistance.slopePerBar * (overlapEnd - resistance.start.index);
      const supAtEnd =
        support.start.price +
        support.slopePerBar * (overlapEnd - support.start.index);

      if (resAtStart <= supAtStart || resAtEnd <= supAtEnd) {
        if (resistance.endIndex >= support.endIndex) {
          support = null;
        } else {
          resistance = null;
        }
      }
    }
  }

  if (!resistance && !support) return null;

  const slopes: number[] = [];
  if (resistance) slopes.push(resistance.slopePerBar);
  if (support) slopes.push(support.slopePerBar);
  const avgSlope = slopes.reduce((acc, s) => acc + s, 0) / slopes.length;
  const refPrice = Math.max(bars[winEnd].close, 1);
  const slopePctPerBar = avgSlope / refPrice;
  const direction =
    slopePctPerBar > 0.0012
      ? 'UP'
      : slopePctPerBar < -0.0012
      ? 'DOWN'
      : 'SIDEWAYS';

  return {
    resistance,
    support,
    direction,
  };
}

