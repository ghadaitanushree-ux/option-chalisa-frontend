import { CandleBar } from './chartEngine';

export type ChartPatternKind = 'W_PATTERN' | 'M_PATTERN' | 'RECENT_SWINGS';

export interface PatternSwingPoint {
  index: number;
  timeSec: number;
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

interface RawPivot {
  index: number;
  timeSec: number;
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
  if (toIdx - fromIdx < 3) return pivots;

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
          price: lowPrice,
          kind: 'TROUGH',
        });
        trend = 1;
        highPrice = b.high;
        highIdx = i;
      } else if (downMove >= reversalAbs) {
        pivots.push({
          index: highIdx,
          timeSec: bars[highIdx].timeSec,
          price: highPrice,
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
          price: highPrice,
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
          price: lowPrice,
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
        price: highPrice,
        kind: 'PEAK',
      });
    }
  } else if (trend === -1) {
    const last = pivots[pivots.length - 1];
    if (!last || lowIdx > last.index) {
      pivots.push({
        index: lowIdx,
        timeSec: bars[lowIdx].timeSec,
        price: lowPrice,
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
): { index: number; price: number; timeSec: number } {
  let bestIdx = startIdx;
  let bestPrice = bars[startIdx].high;
  for (let i = startIdx + 1; i <= endIdx; i++) {
    if (bars[i].high >= bestPrice) {
      bestPrice = bars[i].high;
      bestIdx = i;
    }
  }
  return { index: bestIdx, price: bestPrice, timeSec: bars[bestIdx].timeSec };
}

function findLowestBarBetween(
  bars: CandleBar[],
  startIdx: number,
  endIdx: number
): { index: number; price: number; timeSec: number } {
  let bestIdx = startIdx;
  let bestPrice = bars[startIdx].low;
  for (let i = startIdx + 1; i <= endIdx; i++) {
    if (bars[i].low <= bestPrice) {
      bestPrice = bars[i].low;
      bestIdx = i;
    }
  }
  return { index: bestIdx, price: bestPrice, timeSec: bars[bestIdx].timeSec };
}

function measureWindowStats(
  bars: CandleBar[],
  fromIdx: number,
  toIdx: number
): { span: number; avgRange: number } {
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

    // Bottom symmetry: equal double bottom or slight higher-low W
    const avgBtm = Math.max((exactBtm1.price + exactBtm2.price) * 0.5, 1e-6);
    const btmDiffPct = Math.abs(exactBtm2.price - exactBtm1.price) / avgBtm;
    const isHigherLow =
      exactBtm2.price >= exactBtm1.price * 0.992 &&
      exactBtm2.price <= exactBtm1.price + neckRise * 0.35;

    if (btmDiffPct > 0.025 && !isHigherLow) continue;

    // 1. Full 5-point structure: locate Left High strictly in the recent swing before Btm 1 (without crossing gaps)
    const rawLeftStart = Math.max(leftLookbackFloor, exactBtm1.index - 16);
    const leftSearchStart = findNoGapLeftBound(
      bars,
      rawLeftStart,
      exactBtm1.index,
      avgRange
    );
    if (exactBtm1.index <= leftSearchStart) continue;

    let leftHigh: { index: number; price: number; timeSec: number };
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

    // Reject invalidated pattern if price later broke below bottoms
    const minValidBottom = Math.min(exactBtm1.price, exactBtm2.price);
    const currentClose = bars[winEnd].close;
    if (currentClose < minValidBottom * 0.995) continue;

    // 2. Stop at the exact first candle that crosses the neckline level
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
      // 3. Fresh breakout proximity filter: within last 5 candles & within 2% of neckline
      const barsSinceBreakout = winEnd - breakoutBarIdx;
      if (barsSinceBreakout > MAX_BREAKOUT_BARS_AGO) continue;
      if (distToNeckPct > MAX_NECKLINE_PROXIMITY_PCT) continue;
      if (currentClose < exactNeck.price * 0.985) continue;

      confirmed = true;
      endPt = {
        index: breakoutBarIdx,
        timeSec: bars[breakoutBarIdx].timeSec,
        price: exactNeck.price,
        role: 'BREAKOUT',
        label: 'Breakout',
      };
    } else if (exactBtm2.index < winEnd) {
      // Pending breakout: current price must be recovering upward and within 2% below neckline
      if (winEnd - exactBtm2.index > 16) continue;
      if (currentClose <= exactBtm2.price) continue;
      const gapBelowNeckPct = (exactNeck.price - currentClose) / exactNeck.price;
      if (gapBelowNeckPct < 0 || gapBelowNeckPct > MAX_NECKLINE_PROXIMITY_PCT) {
        continue;
      }

      endPt = {
        index: winEnd,
        timeSec: bars[winEnd].timeSec,
        price: currentClose,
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
        price: leftHigh.price,
        role: 'PEAK',
        label: 'Left High',
      },
      {
        index: exactBtm1.index,
        timeSec: exactBtm1.timeSec,
        price: exactBtm1.price,
        role: 'TROUGH',
        label: 'Btm 1',
      },
      {
        index: exactNeck.index,
        timeSec: exactNeck.timeSec,
        price: exactNeck.price,
        role: 'NECK',
        label: 'Neckline',
      },
      {
        index: exactBtm2.index,
        timeSec: exactBtm2.timeSec,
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

    // Top symmetry: equal double top or slight lower-high M
    const avgTop = Math.max((exactTop1.price + exactTop2.price) * 0.5, 1e-6);
    const topDiffPct = Math.abs(exactTop2.price - exactTop1.price) / avgTop;
    const isLowerHigh =
      exactTop2.price <= exactTop1.price * 1.008 &&
      exactTop2.price >= exactTop1.price - neckDepth * 0.35;

    if (topDiffPct > 0.025 && !isLowerHigh) continue;

    // 1. Full 5-point structure: locate Left Low strictly in the recent swing before Top 1 (without crossing gaps)
    const rawLeftStart = Math.max(leftLookbackFloor, exactTop1.index - 16);
    const leftSearchStart = findNoGapLeftBound(
      bars,
      rawLeftStart,
      exactTop1.index,
      avgRange
    );
    if (exactTop1.index <= leftSearchStart) continue;

    let leftLow: { index: number; price: number; timeSec: number };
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

    // 2. Stop at the exact first candle that crosses below the neckline level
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
      // 3. Fresh breakdown proximity filter: within last 5 candles & within 2% of neckline
      const barsSinceBreak = winEnd - breakdownBarIdx;
      if (barsSinceBreak > MAX_BREAKOUT_BARS_AGO) continue;
      if (distToNeckPct > MAX_NECKLINE_PROXIMITY_PCT) continue;
      if (currentClose > exactNeck.price * 1.015) continue;

      confirmed = true;
      endPt = {
        index: breakdownBarIdx,
        timeSec: bars[breakdownBarIdx].timeSec,
        price: exactNeck.price,
        role: 'BREAKOUT',
        label: 'Breakdown',
      };
    } else if (exactTop2.index < winEnd) {
      // Pending breakdown: current price moving downward within 2% above neckline
      if (winEnd - exactTop2.index > 16) continue;
      if (currentClose >= exactTop2.price) continue;
      const gapAboveNeckPct = (currentClose - exactNeck.price) / exactNeck.price;
      if (gapAboveNeckPct < 0 || gapAboveNeckPct > MAX_NECKLINE_PROXIMITY_PCT) {
        continue;
      }

      endPt = {
        index: winEnd,
        timeSec: bars[winEnd].timeSec,
        price: currentClose,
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
        price: leftLow.price,
        role: 'TROUGH',
        label: 'Left Low',
      },
      {
        index: exactTop1.index,
        timeSec: exactTop1.timeSec,
        price: exactTop1.price,
        role: 'PEAK',
        label: 'Top 1',
      },
      {
        index: exactNeck.index,
        timeSec: exactNeck.timeSec,
        price: exactNeck.price,
        role: 'NECK',
        label: 'Neckline',
      },
      {
        index: exactTop2.index,
        timeSec: exactTop2.timeSec,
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

function buildRecentSwingPointsOnly(
  bars: CandleBar[],
  winEnd: number
): DetectedChartPattern | null {
  // Only draw clear recent swing highs/lows in the last ~40 bars, WITHOUT any horizontal breakout line
  const recentStart = Math.max(0, winEnd - 39);
  const { span, avgRange } = measureWindowStats(bars, recentStart, winEnd);
  if (span <= 0 || winEnd - recentStart < 10) return null;

  const revAbs = Math.max(span * 0.16, avgRange * 1.45);
  const pivots = runZigZag(bars, recentStart, winEnd, revAbs);
  if (pivots.length < 3) return null;

  const recentPivots = pivots.slice(-5);
  const points: PatternSwingPoint[] = recentPivots.map((p) => ({
    index: p.index,
    timeSec: p.timeSec,
    price: p.price,
    role: p.kind,
    label: p.kind === 'PEAK' ? 'H' : 'L',
  }));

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
  if (!Array.isArray(bars) || bars.length < 12) return null;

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
    if (winEnd - rawFrom >= 18) {
      visStart = Math.max(rawFrom, winEnd - 69);
    } else {
      visStart = Math.max(0, winEnd - 49);
    }
  }

  if (winEnd - visStart < 10) return null;

  const subWindows = [
    Math.max(visStart, winEnd - 34),
    visStart,
  ];
  const uniqueStarts = Array.from(new Set(subWindows)).filter(
    (s) => winEnd - s >= 10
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

  return buildRecentSwingPointsOnly(bars, winEnd);
}
