import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ExpiryOption,
  OptionChainRow,
  PayoffChartPoint,
  StrategyLeg,
} from '../types/options';
import {
  computeExpiryPnlAtSpot,
  computeTargetPnlAtSpot,
  formatIstDateTimeSummary,
  getLotSize,
  resolveLegExpiryTimestampMs,
} from '../utils/strategyMath';
import { blackScholesFromMinutes } from '../utils/blackScholes';
import { formatINR, formatSignedINR } from '../utils/formatters';

export type PayoffPrimaryTab =
  | 'PAYOFF_GRAPH'
  | 'PNL_TABLE'
  | 'GREEKS'
  | 'STRATEGY_CHART';

export type PayoffGraphSubTab = 'GRAPH' | 'TABLE';

interface SharedPanelProps {
  symbolLabel: string;
  activeLegs: StrategyLeg[];
  chain: OptionChainRow[];
  expiries: ExpiryOption[];
  spot: number;
  effectiveTargetSpot: number;
  defaultDte: number;
  ivShift: number;
  strikeIvDeltas: Record<string, number>;
  minMs: number;
  maxMs: number;
  clampedTargetMs: number;
  isAtExpiry: boolean;
}

/* -------------------------------------------------------------------------- */
/* 1. Payoff Table (Sub-tab inside Payoff Graph)                              */
/* -------------------------------------------------------------------------- */

interface PayoffTablePanelProps {
  series: PayoffChartPoint[];
  spot: number;
  effectiveTargetSpot: number;
  breakevens: number[];
  activeLegsCount: number;
}

export const PayoffTablePanel: React.FC<PayoffTablePanelProps> = ({
  series,
  spot,
  effectiveTargetSpot,
  breakevens,
  activeLegsCount,
}) => {
  const [density, setDensity] = useState<'KEY' | 'ALL'>('KEY');

  const rows = useMemo(() => {
    if (series.length === 0) return [];
    const sorted = [...series].sort((a, b) => a.spot - b.spot);
    if (density === 'ALL') return sorted;

    const step = Math.max(1, Math.floor(sorted.length / 18));
    const pick = new Set<number>();
    sorted.forEach((_, idx) => {
      if (idx % step === 0 || idx === 0 || idx === sorted.length - 1) {
        pick.add(idx);
      }
    });

    // Always include rows closest to spot, target spot, and breakevens
    const markClosest = (target: number) => {
      let bestIdx = 0;
      let bestDiff = Infinity;
      sorted.forEach((pt, idx) => {
        const diff = Math.abs(pt.spot - target);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = idx;
        }
      });
      pick.add(bestIdx);
    };
    markClosest(spot);
    markClosest(effectiveTargetSpot);
    breakevens.forEach(markClosest);

    return Array.from(pick)
      .sort((a, b) => a - b)
      .map((i) => sorted[i]);
  }, [series, density, spot, effectiveTargetSpot, breakevens]);

  if (activeLegsCount === 0) {
    return (
      <div className="flex h-[370px] items-center justify-center text-xs text-slate-500">
        Add at least one active leg in the Strategy Builder to view the Payoff Table.
      </div>
    );
  }

  return (
    <div className="flex h-[370px] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs">
        <span className="font-medium text-slate-600">
          Spot-by-spot Target Date vs Expiry P&amp;L ({rows.length} levels)
        </span>
        <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
          {(
            [
              ['KEY', 'Key Levels'],
              ['ALL', 'All Points'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setDensity(key)}
              className={`rounded px-2.5 py-0.5 font-semibold transition-colors ${
                density === key
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500">
            <tr>
              <th className="px-4 py-2">Target Price</th>
              <th className="px-3 py-2 text-right">% Move</th>
              <th className="px-3 py-2 text-right">Target Date P&amp;L</th>
              <th className="px-4 py-2 text-right">Expiry P&amp;L</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {rows.map((pt) => {
              const pct = spot > 0 ? ((pt.spot - spot) / spot) * 100 : 0;
              const isNearTarget =
                Math.abs(pt.spot - effectiveTargetSpot) <= Math.max(spot * 0.0008, 1);
              const isBe = breakevens.some(
                (be) => Math.abs(pt.spot - be) <= Math.max(spot * 0.0008, 1)
              );

              return (
                <tr
                  key={pt.spot}
                  className={
                    isNearTarget
                      ? 'bg-blue-50/80'
                      : isBe
                      ? 'bg-amber-50/60'
                      : 'hover:bg-slate-50'
                  }
                >
                  <td className="px-4 py-1.5 font-semibold text-slate-900 whitespace-nowrap">
                    {pt.spot.toLocaleString('en-IN', {
                      minimumFractionDigits: pt.spot % 1 === 0 ? 0 : 2,
                      maximumFractionDigits: 2,
                    })}
                    {isNearTarget && (
                      <span className="ml-1.5 rounded bg-blue-600 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase text-white">
                        Target
                      </span>
                    )}
                    {!isNearTarget && isBe && (
                      <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase text-amber-800">
                        BE
                      </span>
                    )}
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right whitespace-nowrap ${
                      pct > 0.01
                        ? 'text-emerald-600'
                        : pct < -0.01
                        ? 'text-rose-600'
                        : 'text-slate-500'
                    }`}
                  >
                    {pct >= 0 ? '+' : ''}
                    {pct.toFixed(2)}%
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right font-semibold whitespace-nowrap ${
                      pt.targetPnl >= 0 ? 'text-blue-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedINR(pt.targetPnl, 0)}
                  </td>
                  <td
                    className={`px-4 py-1.5 text-right font-semibold whitespace-nowrap ${
                      pt.expiryPnl >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {formatSignedINR(pt.expiryPnl, 0)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. P&L Table (Primary Tab — 2D Scenario Heatmap Matrix)                    */
/* -------------------------------------------------------------------------- */

export const PnlMatrixPanel: React.FC<SharedPanelProps> = ({
  symbolLabel,
  activeLegs,
  chain,
  expiries,
  spot,
  effectiveTargetSpot,
  defaultDte,
  ivShift,
  strikeIvDeltas,
  minMs,
  maxMs,
}) => {
  const [stepPct, setStepPct] = useState<number>(1);
  const [unit, setUnit] = useState<'INR' | 'PCT'>('INR');

  const estimatedCapital = useMemo(() => {
    const prem = activeLegs.reduce((sum, leg) => {
      const qty = Math.max(1, leg.lots) * getLotSize(leg.symbol);
      return sum + Math.abs(leg.entryPrice * qty);
    }, 0);
    return Math.max(prem, spot > 0 ? spot * 2 : 10000);
  }, [activeLegs, spot]);

  const matrix = useMemo(() => {
    if (activeLegs.length === 0 || spot <= 0) {
      return { columns: [] as Array<{ label: string; ms: number; isExpiry: boolean }>, rows: [] as Array<{ strikeSpot: number; pct: number; values: number[] }>, maxAbs: 1 };
    }

    const totalSpan = Math.max(maxMs - minMs, 0);
    const colCount = totalSpan > 0 ? 5 : 1;
    const columns: Array<{ label: string; ms: number; isExpiry: boolean }> = [];
    for (let i = 0; i < colCount; i++) {
      const frac = colCount === 1 ? 1 : i / (colCount - 1);
      const ms = minMs + Math.round(totalSpan * frac);
      const isExpiry = i === colCount - 1;
      const shortDate = formatIstDateTimeSummary(ms).replace(/,?\s*\d{2}:\d{2}\s*(AM|PM)/i, '');
      const label = isExpiry
        ? 'Expiry'
        : i === 0
        ? 'Now'
        : shortDate;
      columns.push({ label, ms, isExpiry });
    }

    const pctLevels = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((m) => m * stepPct);
    let maxAbs = 1;
    const rows = pctLevels.map((pct) => {
      const s = Number((spot * (1 + pct / 100)).toFixed(0));
      const values = columns.map((col) => {
        const val = col.isExpiry
          ? computeExpiryPnlAtSpot(s, activeLegs)
          : computeTargetPnlAtSpot(
              s,
              activeLegs,
              chain,
              0,
              defaultDte,
              ivShift,
              expiries,
              spot,
              col.ms,
              minMs,
              strikeIvDeltas
            );
        if (Math.abs(val) > maxAbs) maxAbs = Math.abs(val);
        return val;
      });
      return { strikeSpot: s, pct, values };
    });

    return { columns, rows, maxAbs };
  }, [
    activeLegs,
    spot,
    minMs,
    maxMs,
    stepPct,
    chain,
    defaultDte,
    ivShift,
    expiries,
    strikeIvDeltas,
  ]);

  if (activeLegs.length === 0) {
    return (
      <div className="flex h-[370px] items-center justify-center text-xs text-slate-500">
        Add at least one active leg in the Strategy Builder to view the P&amp;L Table matrix.
      </div>
    );
  }

  return (
    <div className="flex h-[370px] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs">
        <span className="font-medium text-slate-600">
          {symbolLabel} Scenario P&amp;L Matrix (IV Shift:{' '}
          <strong className="font-mono text-blue-600">
            {ivShift > 0 ? `+${ivShift}%` : `${ivShift}%`}
          </strong>
          )
        </span>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
            {[0.5, 1, 2].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setStepPct(pct)}
                className={`rounded px-2 py-0.5 font-mono font-semibold transition-colors ${
                  stepPct === pct
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ±{pct}%
              </button>
            ))}
          </div>
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
            {(['INR', 'PCT'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`rounded px-2 py-0.5 font-semibold transition-colors ${
                  unit === u
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {u === 'INR' ? '₹' : '%'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-600">
            <tr>
              <th className="sticky left-0 z-20 border-r border-slate-200 bg-white px-3 py-2 text-left">
                {symbolLabel}
              </th>
              {matrix.columns.map((col, idx) => (
                <th
                  key={`${col.label}-${idx}`}
                  className={`px-2.5 py-2 text-right whitespace-nowrap ${
                    col.isExpiry ? 'text-emerald-700' : ''
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {matrix.rows.map((row) => {
              const isSpotRow = row.pct === 0;
              const isTargetRow =
                Math.abs(row.strikeSpot - effectiveTargetSpot) <=
                Math.max(spot * (stepPct / 200), 1);

              return (
                <tr key={row.pct} className={isSpotRow ? 'ring-1 ring-inset ring-blue-300' : ''}>
                  <td
                    className={`sticky left-0 z-10 border-r border-slate-200 px-3 py-2 font-semibold whitespace-nowrap ${
                      isSpotRow
                        ? 'bg-blue-50 text-blue-800'
                        : isTargetRow
                        ? 'bg-slate-50 text-slate-900'
                        : 'bg-white text-slate-800'
                    }`}
                  >
                    <div>{row.strikeSpot.toLocaleString('en-IN')}</div>
                    <div
                      className={`text-[10px] font-normal ${
                        row.pct > 0
                          ? 'text-emerald-600'
                          : row.pct < 0
                          ? 'text-rose-600'
                          : 'text-blue-600'
                      }`}
                    >
                      {row.pct === 0
                        ? 'Spot'
                        : `${row.pct > 0 ? '+' : ''}${row.pct.toFixed(1)}%`}
                    </div>
                  </td>
                  {row.values.map((val, cIdx) => {
                    const intensity = Math.min(Math.abs(val) / matrix.maxAbs, 1);
                    const bgClass =
                      val > 1
                        ? intensity > 0.65
                          ? 'bg-emerald-100/90 text-emerald-800'
                          : intensity > 0.3
                          ? 'bg-emerald-50/90 text-emerald-700'
                          : 'bg-emerald-50/40 text-emerald-700'
                        : val < -1
                        ? intensity > 0.65
                          ? 'bg-rose-100/90 text-rose-800'
                          : intensity > 0.3
                          ? 'bg-rose-50/90 text-rose-700'
                          : 'bg-rose-50/40 text-rose-700'
                        : 'bg-white text-slate-600';

                    const display =
                      unit === 'INR'
                        ? formatSignedINR(val, 0)
                        : `${val >= 0 ? '+' : ''}${((val / estimatedCapital) * 100).toFixed(1)}%`;

                    return (
                      <td
                        key={cIdx}
                        className={`border-r border-slate-100 px-2.5 py-2 text-right text-[11px] font-semibold whitespace-nowrap ${bgClass}`}
                      >
                        {display}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Greeks Table (Primary Tab — Leg-wise & Net Greeks)                      */
/* -------------------------------------------------------------------------- */

interface GreeksTablePanelProps extends SharedPanelProps {
  multiplyByLotSize: boolean;
  onToggleLotSize: () => void;
  multiplyByLots: boolean;
  onToggleLots: () => void;
}

export const GreeksTablePanel: React.FC<GreeksTablePanelProps> = ({
  activeLegs,
  chain,
  expiries,
  effectiveTargetSpot,
  defaultDte,
  ivShift,
  strikeIvDeltas,
  minMs,
  clampedTargetMs,
  multiplyByLotSize,
  onToggleLotSize,
  multiplyByLots,
  onToggleLots,
}) => {
  const data = useMemo(() => {
    const rowMap = new Map<number, OptionChainRow>();
    for (const r of chain) rowMap.set(r.strike, r);

    const totals = {
      delta: 0,
      gamma: 0,
      theta: 0,
      vega: 0,
      timeValue: 0,
      intrinsic: 0,
    };

    const rows = activeLegs.map((leg) => {
      const sideSign = leg.side === 'BUY' ? 1 : -1;
      const mult =
        (multiplyByLots ? Math.max(0, leg.lots) : 1) *
        (multiplyByLotSize ? getLotSize(leg.symbol) : 1);

      const row = rowMap.get(leg.strike);
      const quote = row ? (leg.type === 'CE' ? row.call : row.put) : undefined;
      const rawIv = quote?.iv ?? 14.5;
      const baseIv = Number.isFinite(rawIv) && rawIv > 1 ? rawIv : 14.5;
      const effectiveIv = Math.max(
        baseIv + ivShift + (strikeIvDeltas[`${leg.expiry}::${leg.strike}`] ?? 0),
        1
      );

      const expMs = resolveLegExpiryTimestampMs(leg, defaultDte, expiries, minMs);
      const remMins = Math.max((expMs - clampedTargetMs) / 60_000, 0);
      const bs = blackScholesFromMinutes(
        effectiveTargetSpot,
        leg.strike,
        remMins,
        effectiveIv,
        leg.type,
        0
      );

      const intrinsicUnit =
        leg.type === 'CE'
          ? Math.max(0, effectiveTargetSpot - leg.strike)
          : Math.max(0, leg.strike - effectiveTargetSpot);
      const timeValUnit = Math.max(0, bs.price - intrinsicUnit);

      const item = {
        id: leg.id,
        side: leg.side,
        strike: leg.strike,
        type: leg.type,
        lots: leg.lots,
        expiryLabel:
          expiries.find((e) => e.id === leg.expiry)?.shortLabel ?? leg.expiry,
        iv: effectiveIv,
        delta: sideSign * bs.delta * mult,
        gamma: sideSign * bs.gamma * mult,
        theta: sideSign * bs.theta * mult,
        vega: sideSign * bs.vega * mult,
        timeValue: sideSign * timeValUnit * mult,
        intrinsic: sideSign * intrinsicUnit * mult,
      };

      totals.delta += item.delta;
      totals.gamma += item.gamma;
      totals.theta += item.theta;
      totals.vega += item.vega;
      totals.timeValue += item.timeValue;
      totals.intrinsic += item.intrinsic;
      return item;
    });

    return { rows, totals };
  }, [
    activeLegs,
    chain,
    expiries,
    effectiveTargetSpot,
    defaultDte,
    ivShift,
    strikeIvDeltas,
    minMs,
    clampedTargetMs,
    multiplyByLotSize,
    multiplyByLots,
  ]);

  if (activeLegs.length === 0) {
    return (
      <div className="flex h-[370px] items-center justify-center text-xs text-slate-500">
        Add at least one active leg in the Strategy Builder to inspect leg-wise Greeks.
      </div>
    );
  }

  return (
    <div className="flex h-[370px] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            role="switch"
            aria-checked={multiplyByLotSize}
            onClick={onToggleLotSize}
            className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700"
          >
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                multiplyByLotSize ? 'bg-blue-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  multiplyByLotSize ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>Multiply by Lot Size</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={multiplyByLots}
            onClick={onToggleLots}
            className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700"
          >
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                multiplyByLots ? 'bg-blue-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  multiplyByLots ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>Multiply by Lots</span>
          </button>
        </div>

        <span className="font-mono text-[11px] text-slate-500">
          @ Spot {effectiveTargetSpot.toLocaleString('en-IN')}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500">
            <tr>
              <th className="px-3.5 py-2">Instrument</th>
              <th className="px-2 py-2 text-right">IV</th>
              <th className="px-2 py-2 text-right">Delta</th>
              <th className="px-2 py-2 text-right">Gamma</th>
              <th className="px-2 py-2 text-right">Theta</th>
              <th className="px-2 py-2 text-right">Vega</th>
              <th className="px-2 py-2 text-right">Time Val</th>
              <th className="px-3.5 py-2 text-right">Intrinsic</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {data.rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="px-3.5 py-2 font-sans whitespace-nowrap">
                  <span
                    className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      r.side === 'BUY'
                        ? 'bg-blue-50 text-blue-700'
                        : 'bg-orange-50 text-orange-700'
                    }`}
                  >
                    {r.side === 'BUY' ? 'B' : 'S'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900">
                    {r.strike} {r.type}
                  </span>
                  <span className="ml-1.5 text-[10px] text-slate-500">
                    {r.expiryLabel} · {r.lots}L
                  </span>
                </td>
                <td className="px-2 py-2 text-right text-slate-600">
                  {r.iv.toFixed(1)}%
                </td>
                <td className="px-2 py-2 text-right font-semibold text-slate-800">
                  {r.delta.toFixed(2)}
                </td>
                <td className="px-2 py-2 text-right text-slate-700">
                  {multiplyByLotSize ? r.gamma.toFixed(3) : r.gamma.toFixed(5)}
                </td>
                <td
                  className={`px-2 py-2 text-right font-semibold ${
                    r.theta > 0
                      ? 'text-emerald-600'
                      : r.theta < 0
                      ? 'text-rose-600'
                      : 'text-slate-700'
                  }`}
                >
                  {r.theta.toFixed(1)}
                </td>
                <td className="px-2 py-2 text-right text-slate-800">
                  {r.vega.toFixed(1)}
                </td>
                <td className="px-2 py-2 text-right text-slate-700">
                  {r.timeValue.toFixed(1)}
                </td>
                <td className="px-3.5 py-2 text-right text-slate-700">
                  {r.intrinsic.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="sticky bottom-0 border-t-2 border-slate-200 bg-slate-50 font-mono text-xs font-bold tabular-nums">
            <tr>
              <td className="px-3.5 py-2 font-sans text-slate-900">Total / Net</td>
              <td className="px-2 py-2 text-right text-slate-400">—</td>
              <td className="px-2 py-2 text-right text-blue-700">
                {data.totals.delta.toFixed(2)}
              </td>
              <td className="px-2 py-2 text-right text-slate-900">
                {multiplyByLotSize
                  ? data.totals.gamma.toFixed(3)
                  : data.totals.gamma.toFixed(5)}
              </td>
              <td
                className={`px-2 py-2 text-right ${
                  data.totals.theta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {data.totals.theta.toFixed(1)}
              </td>
              <td className="px-2 py-2 text-right text-slate-900">
                {data.totals.vega.toFixed(1)}
              </td>
              <td className="px-2 py-2 text-right text-slate-900">
                {data.totals.timeValue.toFixed(1)}
              </td>
              <td className="px-3.5 py-2 text-right text-slate-900">
                {data.totals.intrinsic.toFixed(1)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Strategy Chart (Primary Tab — Strategy Value / Time Decay / Delta)      */
/* -------------------------------------------------------------------------- */

export const StrategyChartPanel: React.FC<SharedPanelProps> = ({
  activeLegs,
  chain,
  expiries,
  spot,
  effectiveTargetSpot,
  defaultDte,
  ivShift,
  strikeIvDeltas,
  minMs,
  maxMs,
  clampedTargetMs,
}) => {
  const [chartMode, setChartMode] = useState<'VALUE' | 'THETA' | 'DELTA'>('THETA');

  const kpis = useMemo(() => {
    const rowMap = new Map<number, OptionChainRow>();
    for (const r of chain) rowMap.set(r.strike, r);

    let netValue = 0;
    let timeValue = 0;
    let intrinsicValue = 0;

    for (const leg of activeLegs) {
      const sign = leg.side === 'BUY' ? 1 : -1;
      const qty = Math.max(1, leg.lots) * getLotSize(leg.symbol);
      const row = rowMap.get(leg.strike);
      const quote = row ? (leg.type === 'CE' ? row.call : row.put) : undefined;
      const rawIv = quote?.iv ?? 14.5;
      const baseIv = Number.isFinite(rawIv) && rawIv > 1 ? rawIv : 14.5;
      const effIv = Math.max(
        baseIv + ivShift + (strikeIvDeltas[`${leg.expiry}::${leg.strike}`] ?? 0),
        1
      );
      const expMs = resolveLegExpiryTimestampMs(leg, defaultDte, expiries, minMs);
      const remMins = Math.max((expMs - clampedTargetMs) / 60_000, 0);
      const bs = blackScholesFromMinutes(
        effectiveTargetSpot,
        leg.strike,
        remMins,
        effIv,
        leg.type,
        0
      );
      const intr =
        leg.type === 'CE'
          ? Math.max(0, effectiveTargetSpot - leg.strike)
          : Math.max(0, leg.strike - effectiveTargetSpot);
      const tv = Math.max(0, bs.price - intr);

      netValue += sign * bs.price * qty;
      intrinsicValue += sign * intr * qty;
      timeValue += sign * tv * qty;
    }

    return { netValue, timeValue, intrinsicValue };
  }, [
    activeLegs,
    chain,
    expiries,
    effectiveTargetSpot,
    defaultDte,
    ivShift,
    strikeIvDeltas,
    minMs,
    clampedTargetMs,
  ]);

  const thetaSeries = useMemo(() => {
    if (activeLegs.length === 0) return [];
    const span = Math.max(maxMs - minMs, 0);
    const steps = span > 0 ? 18 : 2;
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const ms = minMs + Math.round(span * frac);
      const label =
        i === steps
          ? 'Expiry'
          : i === 0
          ? 'Now'
          : formatIstDateTimeSummary(ms).replace(/,?\s*\d{2}:\d{2}\s*(AM|PM)/i, '');

      const atTarget = computeTargetPnlAtSpot(
        effectiveTargetSpot,
        activeLegs,
        chain,
        0,
        defaultDte,
        ivShift,
        expiries,
        spot,
        ms,
        minMs,
        strikeIvDeltas
      );
      const atUp = computeTargetPnlAtSpot(
        effectiveTargetSpot * 1.01,
        activeLegs,
        chain,
        0,
        defaultDte,
        ivShift,
        expiries,
        spot,
        ms,
        minMs,
        strikeIvDeltas
      );
      const atDown = computeTargetPnlAtSpot(
        effectiveTargetSpot * 0.99,
        activeLegs,
        chain,
        0,
        defaultDte,
        ivShift,
        expiries,
        spot,
        ms,
        minMs,
        strikeIvDeltas
      );
      points.push({ label, atTarget, atUp, atDown });
    }
    return points;
  }, [
    activeLegs,
    minMs,
    maxMs,
    effectiveTargetSpot,
    chain,
    defaultDte,
    ivShift,
    expiries,
    spot,
    strikeIvDeltas,
  ]);

  const spotProfileSeries = useMemo(() => {
    if (activeLegs.length === 0 || spot <= 0) return [];
    const rowMap = new Map<number, OptionChainRow>();
    for (const r of chain) rowMap.set(r.strike, r);

    const minS = Math.floor(spot * 0.95);
    const maxS = Math.ceil(spot * 1.05);
    const steps = 40;
    const pts = [];

    for (let i = 0; i <= steps; i++) {
      const s = Number((minS + ((maxS - minS) * i) / steps).toFixed(0));
      let combinedValue = 0;
      let netDelta = 0;
      for (const leg of activeLegs) {
        const sign = leg.side === 'BUY' ? 1 : -1;
        const qty = Math.max(1, leg.lots) * getLotSize(leg.symbol);
        const row = rowMap.get(leg.strike);
        const quote = row ? (leg.type === 'CE' ? row.call : row.put) : undefined;
        const rawIv = quote?.iv ?? 14.5;
        const baseIv = Number.isFinite(rawIv) && rawIv > 1 ? rawIv : 14.5;
        const effIv = Math.max(
          baseIv + ivShift + (strikeIvDeltas[`${leg.expiry}::${leg.strike}`] ?? 0),
          1
        );
        const expMs = resolveLegExpiryTimestampMs(leg, defaultDte, expiries, minMs);
        const remMins = Math.max((expMs - clampedTargetMs) / 60_000, 0);
        const bs = blackScholesFromMinutes(s, leg.strike, remMins, effIv, leg.type, 0);
        combinedValue += sign * bs.price * qty;
        netDelta += sign * bs.delta * leg.lots;
      }
      pts.push({
        spot: s,
        combinedValue: Number(combinedValue.toFixed(0)),
        netDelta: Number(netDelta.toFixed(3)),
      });
    }
    return pts;
  }, [
    activeLegs,
    spot,
    chain,
    expiries,
    defaultDte,
    ivShift,
    strikeIvDeltas,
    minMs,
    clampedTargetMs,
  ]);

  if (activeLegs.length === 0) {
    return (
      <div className="flex h-[370px] items-center justify-center text-xs text-slate-500">
        Add at least one active leg in the Strategy Builder to plot Strategy Charts.
      </div>
    );
  }

  return (
    <div className="flex h-[370px] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
          <span className="text-slate-500">
            Net Value{' '}
            <strong className="text-slate-900">{formatINR(Math.abs(kpis.netValue), 0)}</strong>
          </span>
          <span className="text-slate-500">
            Time Val{' '}
            <strong className="text-blue-600">{formatSignedINR(kpis.timeValue, 0)}</strong>
          </span>
          <span className="text-slate-500">
            Intrinsic{' '}
            <strong className="text-slate-900">
              {formatSignedINR(kpis.intrinsicValue, 0)}
            </strong>
          </span>
        </div>

        <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
          {(
            [
              ['THETA', 'Time Decay'],
              ['VALUE', 'Strategy Value'],
              ['DELTA', 'Delta Profile'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setChartMode(key)}
              className={`rounded px-2.5 py-0.5 font-semibold transition-colors whitespace-nowrap ${
                chartMode === key
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 px-2 pt-3 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === 'THETA' ? (
            <ComposedChart
              data={thetaSeries}
              margin={{ top: 12, right: 20, left: 6, bottom: 4 }}
            >
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#475569', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1' }}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={(val: number) =>
                  Math.abs(val) >= 1000
                    ? `${val < 0 ? '-' : ''}₹${(Math.abs(val) / 1000).toFixed(1)}k`
                    : `₹${val}`
                }
                tick={{ fill: '#475569', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
                width={58}
              />
              <Tooltip
                formatter={(val: unknown, name: unknown) => [
                  formatSignedINR(Number(val) || 0, 0),
                  name === 'atTarget'
                    ? 'At Target Spot'
                    : name === 'atUp'
                    ? 'At +1% Spot'
                    : 'At -1% Spot',
                ]}
              />
              <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1} />
              <Line
                type="monotone"
                dataKey="atTarget"
                stroke="#2563EB"
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="atUp"
                stroke="#16A34A"
                strokeWidth={1.6}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="atDown"
                stroke="#DC2626"
                strokeWidth={1.6}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          ) : chartMode === 'VALUE' ? (
            <ComposedChart
              data={spotProfileSeries}
              margin={{ top: 12, right: 20, left: 6, bottom: 4 }}
            >
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="spot"
                tickFormatter={(val: number) => val.toLocaleString('en-IN')}
                tick={{ fill: '#475569', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1' }}
                minTickGap={30}
              />
              <YAxis
                tickFormatter={(val: number) =>
                  Math.abs(val) >= 1000
                    ? `${val < 0 ? '-' : ''}₹${(Math.abs(val) / 1000).toFixed(1)}k`
                    : `₹${val}`
                }
                tick={{ fill: '#475569', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
                width={58}
              />
              <Tooltip
                formatter={(val: unknown) => [
                  formatSignedINR(Number(val) || 0, 0),
                  'Strategy Value',
                ]}
              />
              <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1} />
              <Line
                type="monotone"
                dataKey="combinedValue"
                stroke="#2563EB"
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          ) : (
            <ComposedChart
              data={spotProfileSeries}
              margin={{ top: 12, right: 20, left: 6, bottom: 4 }}
            >
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="spot"
                tickFormatter={(val: number) => val.toLocaleString('en-IN')}
                tick={{ fill: '#475569', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1' }}
                minTickGap={30}
              />
              <YAxis
                tickFormatter={(val: number) => val.toFixed(2)}
                tick={{ fill: '#475569', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
                width={48}
              />
              <Tooltip
                formatter={(val: unknown) => [
                  Number(val).toFixed(3),
                  'Net Delta',
                ]}
              />
              <ReferenceLine y={0} stroke="#94A3B8" strokeWidth={1} />
              <Line
                type="monotone"
                dataKey="netDelta"
                stroke="#2563EB"
                strokeWidth={2.2}
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
