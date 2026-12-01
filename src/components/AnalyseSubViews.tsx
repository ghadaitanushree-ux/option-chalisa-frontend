import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  Calendar,
  Flame,
  Layers,
  LineChart as LineChartIcon,
  Search,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ExpiryOption,
  OptionChainRow,
  OptionType,
  TradeSide,
} from '../types/options';
import { getATMStrike, getLotSize } from '../utils/strategyMath';

/* -------------------------------------------------------------------------- */
/* 1. OPEN INTEREST                                                           */
/* -------------------------------------------------------------------------- */

interface OpenInterestViewProps {
  symbol: string;
  spot: number;
  pcr: number;
  maxPain: number;
  chain: OptionChainRow[];
}

export const OpenInterestView: React.FC<OpenInterestViewProps> = ({
  symbol,
  spot,
  pcr,
  maxPain,
  chain,
}) => {
  const [mode, setMode] = useState<'TOTAL_OI' | 'OI_CHANGE'>('TOTAL_OI');
  const lotSize = getLotSize(symbol);

  const summary = useMemo(() => {
    let totalCall = 0;
    let totalPut = 0;
    let maxCallRow: OptionChainRow | null = null;
    let maxPutRow: OptionChainRow | null = null;

    for (const r of chain) {
      totalCall += r.call.oi;
      totalPut += r.put.oi;
      if (!maxCallRow || r.call.oi > maxCallRow.call.oi) maxCallRow = r;
      if (!maxPutRow || r.put.oi > maxPutRow.put.oi) maxPutRow = r;
    }

    return {
      totalCallLakh: (totalCall / 100000).toFixed(2),
      totalPutLakh: (totalPut / 100000).toFixed(2),
      resistance: maxCallRow?.strike ?? 0,
      support: maxPutRow?.strike ?? 0,
    };
  }, [chain]);

  const chartData = useMemo(
    () =>
      chain.map((r) => ({
        strike: r.strike,
        callVal:
          mode === 'TOTAL_OI'
            ? Number((r.call.oi / 100000).toFixed(2))
            : Number((r.call.oiChange / 100000).toFixed(2)),
        putVal:
          mode === 'TOTAL_OI'
            ? Number((r.put.oi / 100000).toFixed(2))
            : Number((r.put.oiChange / 100000).toFixed(2)),
      })),
    [chain, mode]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total Call OI</div>
          <div className="mt-1 font-mono text-base font-bold text-rose-600">
            {summary.totalCallLakh}L
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total Put OI</div>
          <div className="mt-1 font-mono text-base font-bold text-emerald-600">
            {summary.totalPutLakh}L
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">PCR (OI)</div>
          <div className="mt-1 font-mono text-base font-bold text-slate-900">
            {pcr.toFixed(2)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">
            Max Pain / Spot
          </div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-900">
            {maxPain.toLocaleString('en-IN')} / {spot.toFixed(0)}
          </div>
        </div>
        <div className="col-span-2 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">
            Key Support · Resistance
          </div>
          <div className="mt-1 font-mono text-sm font-bold text-slate-900">
            <span className="text-emerald-600">{summary.support}</span> ·{' '}
            <span className="text-rose-600">{summary.resistance}</span>
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              {symbol} Strike-Wise Open Interest ({mode === 'TOTAL_OI' ? 'Total OI' : 'OI Change'})
            </h2>
            <p className="text-xs text-slate-500">
              Values in Lakhs (1 Lot = {lotSize} Qty) · Green = Put OI Support · Red = Call OI Resistance
            </p>
          </div>
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('TOTAL_OI')}
              className={`rounded px-3 py-1 font-semibold ${
                mode === 'TOTAL_OI'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Total OI
            </button>
            <button
              type="button"
              onClick={() => setMode('OI_CHANGE')}
              className={`rounded px-3 py-1 font-semibold ${
                mode === 'OI_CHANGE'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              OI Change
            </button>
          </div>
        </div>

        <div className="mt-4 h-[360px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="strike"
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              />
              <YAxis
                tickFormatter={(v: number) => `${v}L`}
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  `${Number(value).toFixed(2)}L`,
                  String(name),
                ]}
              />
              <Legend />
              <ReferenceLine y={0} stroke="#94A3B8" />
              <Bar dataKey="callVal" name="Call OI (L)" fill="#E11D48" radius={[3, 3, 0, 0]} />
              <Bar dataKey="putVal" name="Put OI (L)" fill="#16A34A" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. MULTI STRIKE OI                                                         */
/* -------------------------------------------------------------------------- */

interface MultiStrikeOIViewProps {
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
}

const STRIKE_COLORS = ['#2563EB', '#EA580C', '#16A34A', '#9333EA', '#E11D48'];

export const MultiStrikeOIView: React.FC<MultiStrikeOIViewProps> = ({
  symbol,
  spot,
  chain,
}) => {
  const atm = getATMStrike(spot, chain);
  const defaultSelected = useMemo(() => {
    const idx = chain.findIndex((r) => r.strike === atm);
    const start = Math.max(0, idx - 1);
    return chain.slice(start, start + 3).map((r) => r.strike);
  }, [chain, atm]);

  const [selectedStrikes, setSelectedStrikes] = useState<number[]>(defaultSelected);
  const [sideType, setSideType] = useState<'CE' | 'PE'>('CE');

  const activeStrikes =
    selectedStrikes.length > 0 ? selectedStrikes : defaultSelected;

  const toggleStrike = (strike: number) => {
    setSelectedStrikes((prev) => {
      if (prev.includes(strike)) {
        return prev.length > 1 ? prev.filter((s) => s !== strike) : prev;
      }
      return [...prev.slice(-4), strike];
    });
  };

  const intradaySeries = useMemo(() => {
    const times = ['09:15', '10:00', '10:45', '11:30', '12:15', '13:00', '13:45', '14:30', '15:15'];
    return times.map((time, idx) => {
      const progress = (idx + 1) / times.length;
      const point: Record<string, string | number> = { time };
      for (const st of activeStrikes) {
        const row = chain.find((r) => r.strike === st);
        const endOi = row ? (sideType === 'CE' ? row.call.oi : row.put.oi) : 1000000;
        const startOi = Math.max(endOi - (row ? (sideType === 'CE' ? row.call.oiChange : row.put.oiChange) : 0), 100000);
        const val = startOi + (endOi - startOi) * Math.pow(progress, 0.85);
        point[`${st}`] = Number((val / 100000).toFixed(2));
      }
      return point;
    });
  }, [activeStrikes, chain, sideType]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Multi Strike OI Progression — {symbol}
          </h2>
          <p className="text-xs text-slate-500">
            Select up to 5 strikes to compare intraday Open Interest buildup (Lakhs).
          </p>
        </div>

        <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
          {(['CE', 'PE'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSideType(t)}
              className={`rounded px-3 py-1 font-semibold ${
                sideType === t
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'CE' ? 'Calls (CE)' : 'Puts (PE)'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {chain.slice(0, 15).map((r) => {
          const active = activeStrikes.includes(r.strike);
          return (
            <button
              key={r.strike}
              type="button"
              onClick={() => toggleStrike(r.strike)}
              className={`rounded border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {r.strike} {sideType}
            </button>
          );
        })}
      </div>

      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={intradaySeries} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="time"
              tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
            />
            <YAxis
              tickFormatter={(v: number) => `${v}L`}
              tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
            />
            <Tooltip formatter={(val: unknown) => [`${Number(val).toFixed(2)}L`, 'OI']} />
            <Legend />
            {activeStrikes.map((st, idx) => (
              <Line
                key={st}
                type="monotone"
                dataKey={`${st}`}
                name={`${st} ${sideType}`}
                stroke={STRIKE_COLORS[idx % STRIKE_COLORS.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. FII DII DATA                                                            */
/* -------------------------------------------------------------------------- */

const FII_DII_ROWS = [
  { date: '24 Nov', fiiCash: -1842.5, diiCash: 2415.8, fiiIdxFut: -12450, fiiIdxOpt: 28400 },
  { date: '21 Nov', fiiCash: -920.1, diiCash: 1510.4, fiiIdxFut: -6120, fiiIdxOpt: 19200 },
  { date: '20 Nov', fiiCash: 642.8, diiCash: 412.2, fiiIdxFut: 8400, fiiIdxOpt: -11500 },
  { date: '19 Nov', fiiCash: -2315.0, diiCash: 2890.6, fiiIdxFut: -18200, fiiIdxOpt: 41200 },
  { date: '18 Nov', fiiCash: -1104.3, diiCash: 1685.0, fiiIdxFut: -4890, fiiIdxOpt: 14600 },
];

export const FiiDiiDataView: React.FC = () => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">FII Cash (Latest)</div>
          <div className="mt-1 font-mono text-base font-bold text-rose-600">
            -₹1,842.50 Cr
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">DII Cash (Latest)</div>
          <div className="mt-1 font-mono text-base font-bold text-emerald-600">
            +₹2,415.80 Cr
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">FII Index Fut Long %</div>
          <div className="mt-1 font-mono text-base font-bold text-amber-700">
            34.8% (Bearish)
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Net Institutional Flow</div>
          <div className="mt-1 font-mono text-base font-bold text-emerald-600">
            +₹573.30 Cr
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="font-display text-sm font-bold text-slate-900">
          FII / DII Cash &amp; Index Derivatives Flow (₹ Cr)
        </h2>
        <div className="mt-3 h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={[...FII_DII_ROWS].reverse()}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              />
              <YAxis
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              />
              <Tooltip />
              <Legend />
              <ReferenceLine y={0} stroke="#94A3B8" />
              <Bar dataKey="fiiCash" name="FII Cash (Cr)" fill="#E11D48" radius={[3, 3, 0, 0]} />
              <Bar dataKey="diiCash" name="DII Cash (Cr)" fill="#16A34A" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Date</th>
                <th className="px-3 py-2 text-right font-semibold">FII Cash (Cr)</th>
                <th className="px-3 py-2 text-right font-semibold">DII Cash (Cr)</th>
                <th className="px-3 py-2 text-right font-semibold">FII Idx Futures (Cr)</th>
                <th className="px-3 py-2 text-right font-semibold">FII Idx Options (Cr)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 font-mono">
              {FII_DII_ROWS.map((r) => (
                <tr key={r.date} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-sans font-semibold text-slate-800">{r.date}</td>
                  <td className={`px-3 py-2 text-right font-semibold ${r.fiiCash >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {r.fiiCash >= 0 ? '+' : ''}{r.fiiCash.toFixed(1)}
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold ${r.diiCash >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {r.diiCash >= 0 ? '+' : ''}{r.diiCash.toFixed(1)}
                  </td>
                  <td className={`px-3 py-2 text-right ${r.fiiIdxFut >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {r.fiiIdxFut >= 0 ? '+' : ''}{r.fiiIdxFut.toLocaleString('en-IN')}
                  </td>
                  <td className={`px-3 py-2 text-right ${r.fiiIdxOpt >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {r.fiiIdxOpt >= 0 ? '+' : ''}{r.fiiIdxOpt.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. LIVE OPTIONS CHARTS                                                     */
/* -------------------------------------------------------------------------- */

interface LiveOptionsChartsViewProps {
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
  onAddLeg: (side: TradeSide, type: OptionType, strike: number, ltp: number) => void;
}

export const LiveOptionsChartsView: React.FC<LiveOptionsChartsViewProps> = ({
  symbol,
  spot,
  chain,
  onAddLeg,
}) => {
  const atm = getATMStrike(spot, chain);
  const [selectedStrike, setSelectedStrike] = useState<number>(atm);
  const [optType, setOptType] = useState<OptionType>('CE');

  const activeRow =
    chain.find((r) => r.strike === selectedStrike) ||
    chain.find((r) => r.strike === atm) ||
    chain[0];

  const contract = activeRow
    ? optType === 'CE'
      ? activeRow.call
      : activeRow.put
    : null;

  const intradayChart = useMemo(() => {
    if (!contract) return [];
    const times = ['09:15', '10:00', '10:45', '11:30', '12:15', '13:00', '13:45', '14:30', '15:15'];
    const baseLtp = Math.max(contract.ltp / (1 + contract.ltpChangePct / 100), 1);
    return times.map((time, idx) => {
      const t = idx / (times.length - 1);
      const wave = Math.sin(idx * 1.1) * baseLtp * 0.035;
      const ltp = Number(
        Math.max(baseLtp + (contract.ltp - baseLtp) * t + (idx === times.length - 1 ? 0 : wave), 0.5).toFixed(2)
      );
      return {
        time,
        ltp,
        vwap: Number((ltp * 0.985 + baseLtp * 0.015).toFixed(2)),
        iv: Number((contract.iv + (0.5 - t) * 0.6).toFixed(2)),
      };
    });
  }, [contract]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <LineChartIcon className="h-4 w-4 text-blue-600" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Live Options Charts — {symbol} {activeRow?.strike} {optType}
            </h2>
            <p className="text-xs text-slate-500">
              Intraday option premium, VWAP, and IV curve synced with active chain quotes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select strike"
            value={activeRow?.strike ?? atm}
            onChange={(e) => setSelectedStrike(Number(e.target.value))}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900"
          >
            {chain.map((r) => (
              <option key={r.strike} value={r.strike}>
                {r.strike}
              </option>
            ))}
          </select>

          <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            {(['CE', 'PE'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setOptType(t)}
                className={`rounded px-2.5 py-1 font-semibold ${
                  optType === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {activeRow && contract && (
            <>
              <button
                type="button"
                onClick={() => onAddLeg('BUY', optType, activeRow.strike, contract.ltp)}
                className="rounded bg-blue-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
              >
                Buy (B)
              </button>
              <button
                type="button"
                onClick={() => onAddLeg('SELL', optType, activeRow.strike, contract.ltp)}
                className="rounded bg-orange-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-orange-600"
              >
                Sell (S)
              </button>
            </>
          )}
        </div>
      </div>

      {contract && (
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs sm:grid-cols-5">
          <div>
            <span className="font-sans text-[10px] text-slate-500">LTP</span>
            <div className="font-bold text-slate-900">₹{contract.ltp.toFixed(2)}</div>
          </div>
          <div>
            <span className="font-sans text-[10px] text-slate-500">IV</span>
            <div className="font-bold text-slate-900">{contract.iv.toFixed(2)}%</div>
          </div>
          <div>
            <span className="font-sans text-[10px] text-slate-500">Delta</span>
            <div className="font-bold text-slate-900">{contract.delta.toFixed(2)}</div>
          </div>
          <div>
            <span className="font-sans text-[10px] text-slate-500">Theta</span>
            <div className="font-bold text-rose-600">{contract.theta.toFixed(2)}</div>
          </div>
          <div>
            <span className="font-sans text-[10px] text-slate-500">Open Interest</span>
            <div className="font-bold text-slate-900">
              {(contract.oi / 100000).toFixed(2)}L
            </div>
          </div>
        </div>
      )}

      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={intradayChart}>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="time" tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
            <YAxis tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="ltp" name="Option LTP (₹)" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3 }} />
            <Line type="monotone" dataKey="vwap" name="VWAP (₹)" stroke="#EA580C" strokeDasharray="4 4" strokeWidth={1.8} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. MULTI STRADDLE-STRANGLE CHARTS                                          */
/* -------------------------------------------------------------------------- */

interface MultiStraddleViewProps {
  symbol: string;
  spot: number;
  chain: OptionChainRow[];
}

export const MultiStraddleStrangleView: React.FC<MultiStraddleViewProps> = ({
  symbol,
  spot,
  chain,
}) => {
  const atm = getATMStrike(spot, chain);
  const straddleRow = chain.find((r) => r.strike === atm);
  const strangleCall = chain.find((r) => r.strike === atm + 200);
  const stranglePut = chain.find((r) => r.strike === atm - 200);

  const atmStraddlePrice = straddleRow
    ? Number((straddleRow.call.ltp + straddleRow.put.ltp).toFixed(2))
    : 0;
  const stranglePrice =
    strangleCall && stranglePut
      ? Number((strangleCall.call.ltp + stranglePut.put.ltp).toFixed(2))
      : 0;

  const series = useMemo(() => {
    const times = ['09:15', '10:00', '10:45', '11:30', '12:15', '13:00', '13:45', '14:30', '15:15'];
    return times.map((time, idx) => {
      const decay = 1 + (1 - idx / (times.length - 1)) * 0.14;
      return {
        time,
        straddle: Number((atmStraddlePrice * decay).toFixed(2)),
        strangle: Number((stranglePrice * decay * 1.04).toFixed(2)),
      };
    });
  }, [atmStraddlePrice, stranglePrice]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Multi Straddle–Strangle Combined Premium Charts ({symbol})
          </h2>
          <p className="text-xs text-slate-500">
            Track combined ATM Straddle ({atm} CE+PE) and ±200 Strangle premium decay intraday.
          </p>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs">
          <span>
            {atm} Straddle:{' '}
            <strong className="text-blue-600">₹{atmStraddlePrice.toFixed(2)}</strong>
          </span>
          <span>
            ±200 Strangle:{' '}
            <strong className="text-orange-600">₹{stranglePrice.toFixed(2)}</strong>
          </span>
        </div>
      </div>

      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series}>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="time" tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
            <YAxis tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="straddle" name={`${atm} Straddle (₹)`} stroke="#2563EB" strokeWidth={2.5} />
            <Line type="monotone" dataKey="strangle" name={`±200 Strangle (₹)`} stroke="#EA580C" strokeWidth={2.5} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. IV CHART (VOLATILITY SMILE / SKEW)                                      */
/* -------------------------------------------------------------------------- */

interface IVChartViewProps {
  symbol: string;
  spot: number;
  indiaVix: number;
  ivp: number;
  chain: OptionChainRow[];
}

export const IVChartView: React.FC<IVChartViewProps> = ({
  symbol,
  spot,
  indiaVix,
  ivp,
  chain,
}) => {
  const ivData = useMemo(
    () =>
      chain.map((r) => ({
        strike: r.strike,
        callIV: r.call.iv,
        putIV: r.put.iv,
      })),
    [chain]
  );

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Implied Volatility (IV) Skew &amp; Smile — {symbol}
          </h2>
          <p className="text-xs text-slate-500">
            Strike-by-strike Call IV vs Put IV curve from active option chain quotes.
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs">
          <span>
            INDIAVIX: <strong className="text-slate-900">{indiaVix.toFixed(2)}</strong>
          </span>
          <span>
            IV Percentile: <strong className="text-blue-600">{ivp}</strong>
          </span>
        </div>
      </div>

      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={ivData}>
            <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="strike" tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }} />
            <YAxis
              domain={['auto', 'auto']}
              tickFormatter={(v: number) => `${v}%`}
              tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono' }}
            />
            <Tooltip formatter={(v: unknown) => [`${Number(v).toFixed(2)}%`, 'IV']} />
            <Legend />
            <ReferenceLine
              x={getATMStrike(spot, chain)}
              stroke="#EA580C"
              strokeDasharray="4 4"
              label={{ value: 'ATM', position: 'top', fill: '#EA580C', fontSize: 11 }}
            />
            <Line type="monotone" dataKey="callIV" name="Call IV (%)" stroke="#2563EB" strokeWidth={2} dot={{ r: 2.5 }} />
            <Line type="monotone" dataKey="putIV" name="Put IV (%)" stroke="#E11D48" strokeWidth={2} dot={{ r: 2.5 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. STOCK DATA, SCREENER, TECHNICAL SIGNALS, MARKET ANALYSIS, CALENDAR, MAP */
/* -------------------------------------------------------------------------- */

const FNO_UNIVERSE = [
  { symbol: 'NIFTY', sector: 'Index', ltp: 25349.65, chgPct: -1.75, iv: 14.2, ivp: 42, pcr: 0.89, oiChg: 12.4, buildup: 'Short Buildup', rsi: 44.2, signal: 'Neutral-Bearish' },
  { symbol: 'BANKNIFTY', sector: 'Banking', ltp: 52180.40, chgPct: -1.48, iv: 16.4, ivp: 48, pcr: 0.94, oiChg: 9.8, buildup: 'Short Buildup', rsi: 46.8, signal: 'Neutral' },
  { symbol: 'FINNIFTY', sector: 'Financials', ltp: 23890.10, chgPct: -1.29, iv: 15.1, ivp: 44, pcr: 0.91, oiChg: 7.2, buildup: 'Long Unwinding', rsi: 48.1, signal: 'Neutral' },
  { symbol: 'MIDCPNIFTY', sector: 'Midcap', ltp: 12645.75, chgPct: -1.54, iv: 17.8, ivp: 51, pcr: 0.86, oiChg: 14.1, buildup: 'Short Buildup', rsi: 42.5, signal: 'Bearish' },
  { symbol: 'RELIANCE', sector: 'Energy', ltp: 1284.40, chgPct: 1.42, iv: 22.1, ivp: 58, pcr: 1.18, oiChg: 16.5, buildup: 'Long Buildup', rsi: 61.4, signal: 'Bullish' },
  { symbol: 'HDFCBANK', sector: 'Banking', ltp: 1742.15, chgPct: 0.85, iv: 18.9, ivp: 39, pcr: 1.09, oiChg: 8.4, buildup: 'Long Buildup', rsi: 57.2, signal: 'Bullish' },
  { symbol: 'TCS', sector: 'IT', ltp: 4186.80, chgPct: 1.94, iv: 20.5, ivp: 63, pcr: 1.24, oiChg: -6.2, buildup: 'Short Covering', rsi: 64.8, signal: 'Strong Bullish' },
  { symbol: 'INFY', sector: 'IT', ltp: 1894.30, chgPct: 1.12, iv: 21.4, ivp: 54, pcr: 1.11, oiChg: -4.9, buildup: 'Short Covering', rsi: 59.0, signal: 'Bullish' },
  { symbol: 'ICICIBANK', sector: 'Banking', ltp: 1298.50, chgPct: -0.62, iv: 19.6, ivp: 46, pcr: 0.92, oiChg: 5.1, buildup: 'Long Unwinding', rsi: 49.5, signal: 'Neutral' },
  { symbol: 'TATAMOTORS', sector: 'Auto', ltp: 786.25, chgPct: -2.41, iv: 31.2, ivp: 78, pcr: 0.68, oiChg: 21.4, buildup: 'Short Buildup', rsi: 36.1, signal: 'Strong Bearish' },
  { symbol: 'SUNPHARMA', sector: 'Pharma', ltp: 1814.90, chgPct: 0.48, iv: 23.0, ivp: 49, pcr: 1.04, oiChg: 4.3, buildup: 'Long Buildup', rsi: 55.3, signal: 'Bullish' },
  { symbol: 'SBIN', sector: 'Banking', ltp: 818.60, chgPct: -1.15, iv: 26.4, ivp: 61, pcr: 0.81, oiChg: 11.7, buildup: 'Short Buildup', rsi: 43.9, signal: 'Bearish' },
];

export const StockDataView: React.FC<{ onOpenIndexChain: (sym: string) => void }> = ({
  onOpenIndexChain,
}) => {
  const [query, setQuery] = useState('');
  const filtered = FNO_UNIVERSE.filter(
    (item) =>
      item.symbol.toLowerCase().includes(query.trim().toLowerCase()) ||
      item.sector.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            F&amp;O Stock &amp; Index Data Explorer
          </h2>
          <p className="text-xs text-slate-500">
            Spot, IV, IV Percentile, PCR, and Open Interest buildup across NSE derivatives.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter symbol or sector..."
            className="w-44 bg-transparent text-xs text-slate-800 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold">Symbol</th>
              <th className="px-4 py-2.5 text-left font-semibold">Sector</th>
              <th className="px-4 py-2.5 text-right font-semibold">LTP</th>
              <th className="px-4 py-2.5 text-right font-semibold">Chg %</th>
              <th className="px-4 py-2.5 text-right font-semibold">ATM IV</th>
              <th className="px-4 py-2.5 text-right font-semibold">IVP</th>
              <th className="px-4 py-2.5 text-right font-semibold">PCR</th>
              <th className="px-4 py-2.5 text-left font-semibold">OI Buildup</th>
              <th className="px-4 py-2.5 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 font-mono">
            {filtered.map((item) => (
              <tr key={item.symbol} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-sans font-bold text-slate-900">{item.symbol}</td>
                <td className="px-4 py-2.5 font-sans text-slate-500">{item.sector}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                  {item.ltp.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </td>
                <td className={`px-4 py-2.5 text-right font-semibold ${item.chgPct >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {item.chgPct >= 0 ? '+' : ''}{item.chgPct.toFixed(2)}%
                </td>
                <td className="px-4 py-2.5 text-right text-slate-700">{item.iv.toFixed(1)}%</td>
                <td className="px-4 py-2.5 text-right text-slate-700">{item.ivp}</td>
                <td className="px-4 py-2.5 text-right text-slate-700">{item.pcr.toFixed(2)}</td>
                <td className="px-4 py-2.5 font-sans">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      item.buildup.includes('Long Buildup') || item.buildup.includes('Short Covering')
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {item.buildup}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-sans">
                  {['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'].includes(item.symbol) ? (
                    <button
                      type="button"
                      onClick={() => onOpenIndexChain(item.symbol)}
                      className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      Open Chain
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Cash/F&amp;O</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export const ScreenerView: React.FC = () => {
  const [filter, setFilter] = useState<'ALL' | 'LONG_BUILDUP' | 'SHORT_COVERING' | 'HIGH_IVP'>('ALL');

  const rows = FNO_UNIVERSE.filter((item) => {
    if (filter === 'LONG_BUILDUP') return item.buildup === 'Long Buildup';
    if (filter === 'SHORT_COVERING') return item.buildup === 'Short Covering';
    if (filter === 'HIGH_IVP') return item.ivp >= 55;
    return true;
  });

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-blue-600" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Options &amp; OI Screener
            </h2>
            <p className="text-xs text-slate-500">
              Screen F&amp;O contracts by Open Interest buildup, Short Covering, and high IV Rank.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['ALL', 'All Contracts'],
              ['LONG_BUILDUP', 'Long Buildup'],
              ['SHORT_COVERING', 'Short Covering'],
              ['HIGH_IVP', 'High IVP (≥55)'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${
                filter === key
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((item) => (
          <div
            key={item.symbol}
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                {item.symbol}
              </span>
              <span
                className={`font-mono text-xs font-bold ${
                  item.chgPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {item.chgPct >= 0 ? '+' : ''}{item.chgPct.toFixed(2)}%
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px]">
              <div>
                <span className="font-sans text-slate-500">IVP</span>
                <div className="font-bold text-slate-900">{item.ivp}</div>
              </div>
              <div>
                <span className="font-sans text-slate-500">OI Chg</span>
                <div className="font-bold text-slate-900">
                  {item.oiChg >= 0 ? '+' : ''}{item.oiChg}%
                </div>
              </div>
              <div>
                <span className="font-sans text-slate-500">PCR</span>
                <div className="font-bold text-slate-900">{item.pcr.toFixed(2)}</div>
              </div>
            </div>
            <div className="mt-2 text-[11px] font-semibold text-blue-700">
              {item.buildup}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export const TechnicalSignalsView: React.FC<{ symbol: string; spot: number; pcr: number }> = ({
  symbol,
  spot,
  pcr,
}) => {
  const [timeframe, setTimeframe] = useState<'5m' | '15m' | '1H' | '1D'>('15m');

  const indicators = [
    { name: 'RSI (14)', value: timeframe === '1D' ? '48.6' : '44.2', state: 'Neutral' },
    { name: 'MACD (12,26)', value: '-32.4', state: 'Bearish' },
    { name: 'EMA 20 vs 50', value: `${(spot * 1.003).toFixed(0)}`, state: 'Bearish' },
    { name: 'Supertrend (10,3)', value: `${(spot * 1.008).toFixed(0)}`, state: 'Sell' },
    { name: 'VWAP Intraday', value: `${(spot * 1.002).toFixed(0)}`, state: 'Below VWAP' },
    { name: 'PCR Derivative Bias', value: pcr.toFixed(2), state: pcr >= 1 ? 'Bullish' : 'Neutral-Bearish' },
  ];

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-blue-600" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Technical Signals — {symbol} ({timeframe})
            </h2>
            <p className="text-xs text-slate-500">
              Oscillators, moving averages, and pivot levels synced with spot {spot.toFixed(2)}.
            </p>
          </div>
        </div>
        <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
          {(['5m', '15m', '1H', '1D'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`rounded px-2.5 py-1 font-mono font-semibold ${
                timeframe === tf ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {indicators.map((ind) => (
          <div key={ind.name} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-medium text-slate-500">{ind.name}</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-base font-bold text-slate-900">{ind.value}</span>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                  ind.state.includes('Bullish')
                    ? 'bg-emerald-50 text-emerald-700'
                    : ind.state.includes('Bearish') || ind.state === 'Sell'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {ind.state}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export const MarketAnalysisView: React.FC<{
  symbol: string;
  spot: number;
  indiaVix: number;
  pcr: number;
  maxPain: number;
}> = ({ symbol, spot, indiaVix, pcr, maxPain }) => {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <BarChart2 className="h-4 w-4 text-blue-600" />
        <h2 className="font-display text-sm font-bold text-slate-900">
          Market Analysis &amp; Breadth Snapshot
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold text-slate-700">NSE Market Breadth</div>
          <div className="mt-2 flex items-center justify-between font-mono text-xs">
            <span className="text-emerald-600 font-bold">Advances: 18</span>
            <span className="text-rose-600 font-bold">Declines: 32</span>
          </div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-rose-200">
            <div className="bg-emerald-500" style={{ width: '36%' }} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            IT &amp; Energy advancing; Banking and Auto dragging {symbol}.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold text-slate-700">Volatility Regime</div>
          <div className="mt-2 font-mono text-lg font-bold text-slate-900">
            INDIA VIX {indiaVix.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Moderate volatility regime. Defined-risk spreads &amp; iron condors retain positive theta carry.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold text-slate-700">Derivatives Positioning</div>
          <div className="mt-2 font-mono text-xs text-slate-800 space-y-1">
            <div>Spot: <strong>{spot.toFixed(2)}</strong></div>
            <div>PCR: <strong>{pcr.toFixed(2)}</strong></div>
            <div>Max Pain: <strong>{maxPain.toLocaleString('en-IN')}</strong></div>
          </div>
        </div>
      </div>
    </section>
  );
};

export const StockMarketCalendarView: React.FC<{ expiries: ExpiryOption[] }> = ({
  expiries,
}) => {
  const events = [
    ...expiries.map((e) => ({
      date: e.shortLabel,
      title: `NIFTY ${e.isMonthly ? 'Monthly' : 'Weekly'} F&O Expiry`,
      category: 'Expiry',
      impact: 'High',
    })),
    { date: '05 Dec', title: 'RBI Monetary Policy Committee (MPC) Rate Decision', category: 'Macro', impact: 'High' },
    { date: '12 Dec', title: 'India CPI Inflation & IIP Release', category: 'Macro', impact: 'Medium' },
    { date: '25 Dec', title: 'Christmas — NSE Trading Holiday', category: 'Holiday', impact: 'Closed' },
  ];

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <Calendar className="h-4 w-4 text-blue-600" />
        <h2 className="font-display text-sm font-bold text-slate-900">
          Stock Market, Expiry &amp; Macro Calendar
        </h2>
      </div>
      <div className="mt-3 divide-y divide-slate-200/80">
        {events.map((ev, i) => (
          <div key={`${ev.date}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
            <div className="flex items-center gap-3">
              <span className="w-16 rounded bg-slate-100 px-2 py-1 text-center font-mono font-bold text-slate-800">
                {ev.date}
              </span>
              <span className="font-semibold text-slate-900">{ev.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                {ev.category}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                  ev.impact === 'High'
                    ? 'bg-orange-50 text-orange-700'
                    : ev.impact === 'Closed'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {ev.impact}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export const HeatmapView: React.FC<{ onOpenIndexChain: (sym: string) => void }> = ({
  onOpenIndexChain,
}) => {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-orange-500" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              NSE F&amp;O Sector &amp; Stock Heatmap
            </h2>
            <p className="text-xs text-slate-500">
              Color intensity reflects price change % and Open Interest buildup.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-emerald-700">
            <TrendingUp className="h-3.5 w-3.5" /> Bullish
          </span>
          <span className="inline-flex items-center gap-1 text-rose-700">
            <TrendingDown className="h-3.5 w-3.5" /> Bearish
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {FNO_UNIVERSE.map((item) => {
          const pos = item.chgPct >= 0;
          const strong = Math.abs(item.chgPct) >= 1.5;
          const tileClass = pos
            ? strong
              ? 'border-emerald-300 bg-emerald-100 text-emerald-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : strong
            ? 'border-rose-300 bg-rose-100 text-rose-950'
            : 'border-rose-200 bg-rose-50 text-rose-900';

          const isIndex = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'].includes(item.symbol);

          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => {
                if (isIndex) onOpenIndexChain(item.symbol);
              }}
              className={`flex flex-col justify-between rounded-lg border p-3 text-left transition-transform hover:scale-[1.01] ${tileClass} ${
                isIndex ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs font-bold">{item.symbol}</span>
                <span className="text-[10px] opacity-75">{item.sector}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-xs font-semibold">
                  {item.ltp.toLocaleString('en-IN')}
                </span>
                <span className="text-sm font-bold">
                  {pos ? '+' : ''}{item.chgPct.toFixed(2)}%
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] opacity-85">
                <span>{item.buildup}</span>
                <span className="font-mono">IV {item.iv}%</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export { Layers };
