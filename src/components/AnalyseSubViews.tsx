import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  Calendar,
  Flame,
  Layers,
  LineChart as LineChartIcon,
  Radio,
  RefreshCw,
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
  FeedConfig,
  FeedMode,
  LiveConnectionStatus,
  LiveQuoteSnapshot,
  OptionChainRow,
  OptionType,
  TradeSide,
} from '../types/options';
import { BUILTIN_FNO_INSTRUMENTS, FnoInstrument } from '../data/fnoInstruments';
import { buildBackendHeaders, normalizeRestBaseUrl } from '../utils/backendConfig';
import {
  CandleBar,
  CandleTimeframe,
  computeEMAFromValues,
  computeRSIValues,
  computeVWAPValues,
  generateFallbackCandles,
  parseBackendCandlesResponse,
} from '../utils/chartEngine';
import { getATMStrike, getLotSize } from '../utils/strategyMath';

/* -------------------------------------------------------------------------- */
/* SHARED LIVE EXPLORER BUILDER                                               */
/* -------------------------------------------------------------------------- */

interface ExplorerQuoteRow {
  symbol: string;
  sector: string;
  ltp: number;
  chgPct: number;
  iv: number;
  ivp: number;
  pcr: number;
  oiChg: number;
  buildup: string;
  isLiveSynced: boolean;
  isActive: boolean;
}

const SECTOR_OVERRIDES: Record<string, string> = {
  NIFTY: 'Index',
  BANKNIFTY: 'Banking Index',
  FINNIFTY: 'Financials Index',
  MIDCPNIFTY: 'Midcap Index',
  SENSEX: 'Index',
  RELIANCE: 'Energy',
  HDFCBANK: 'Banking',
  ICICIBANK: 'Banking',
  SBIN: 'Banking',
  AXISBANK: 'Banking',
  KOTAKBANK: 'Banking',
  INDUSINDBK: 'Banking',
  TCS: 'IT',
  INFY: 'IT',
  WIPRO: 'IT',
  HCLTECH: 'IT',
  TECHM: 'IT',
  TATAMOTORS: 'Auto',
  MARUTI: 'Auto',
  M_M: 'Auto',
  BAJAJ_AUTO: 'Auto',
  SUNPHARMA: 'Pharma',
  DRREDDY: 'Pharma',
  CIPLA: 'Pharma',
  ITC: 'FMCG',
  HINDUNILVR: 'FMCG',
  BHARTIARTL: 'Telecom',
  LT: 'Infrastructure',
  BAJFINANCE: 'Financials',
  ADANIENT: 'Metals / Congl.',
  TITAN: 'Consumer',
  TATASTEEL: 'Metals',
};

function inferBuildupLabel(chgPct: number, pcr: number): string {
  if (chgPct >= 0.4) {
    return pcr >= 1.0 ? 'Long Buildup' : 'Short Covering';
  }
  if (chgPct <= -0.4) {
    return pcr <= 0.95 ? 'Short Buildup' : 'Long Unwinding';
  }
  return pcr >= 1.05 ? 'Put Writing Support' : 'Call Writing Cap';
}

function buildExplorerRows(params: {
  activeSymbol?: string;
  spot?: number;
  prevClose?: number;
  pcr?: number;
  chain?: OptionChainRow[];
  instruments?: FnoInstrument[];
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  feedMode?: FeedMode;
}): ExplorerQuoteRow[] {
  const list =
    params.instruments && params.instruments.length > 0
      ? params.instruments
      : BUILTIN_FNO_INSTRUMENTS;
  const activeUpper = (params.activeSymbol || '').trim().toUpperCase();
  const quotes = params.liveQuotesBySymbol || {};

  let activeAtmIv = 15.0;
  let activeOiChgPct = 0;
  if (params.chain && params.chain.length > 0 && (params.spot ?? 0) > 0) {
    const atm = getATMStrike(params.spot!, params.chain);
    const atmRow = params.chain.find((r) => r.strike === atm);
    if (atmRow) {
      const ivs = [atmRow.call.iv, atmRow.put.iv].filter((v) => v > 0);
      if (ivs.length > 0) {
        activeAtmIv = Number((ivs.reduce((a, b) => a + b, 0) / ivs.length).toFixed(1));
      }
    }
    let totalOi = 0;
    let totalChg = 0;
    for (const r of params.chain) {
      totalOi += r.call.oi + r.put.oi;
      totalChg += r.call.oiChange + r.put.oiChange;
    }
    if (totalOi > 0) {
      activeOiChgPct = Number(((totalChg / totalOi) * 100).toFixed(1));
    }
  }

  return list.map((inst) => {
    const sym = inst.symbol.toUpperCase();
    const q = quotes[sym];
    const isActive = Boolean(activeUpper && sym === activeUpper);

    const ltp =
      isActive && (params.spot ?? 0) > 0
        ? params.spot!
        : q?.spot ?? inst.spot;
    const prev =
      isActive && (params.prevClose ?? 0) > 0
        ? params.prevClose!
        : q?.prevClose ?? inst.prevClose;
    const chgPct = prev > 0 ? Number((((ltp - prev) / prev) * 100).toFixed(2)) : 0;

    const rowPcr = isActive
      ? params.pcr ?? q?.pcr ?? 1.0
      : q?.pcr && q.pcr > 0
      ? q.pcr
      : chgPct >= 0
      ? 1.08
      : 0.88;
    const rowIv = isActive
      ? activeAtmIv
      : q?.atmIv && q.atmIv > 0
      ? q.atmIv
      : inst.vix;
    const rowIvp = q?.ivp ?? inst.ivp;
    const buildup =
      isActive && params.chain && params.chain.length > 0
        ? inferBuildupLabel(chgPct, rowPcr)
        : q?.oiBuildup || inferBuildupLabel(chgPct, rowPcr);

    return {
      symbol: sym,
      sector:
        SECTOR_OVERRIDES[sym] ||
        (inst.category === 'INDEX' ? 'Index' : 'F&O Stock'),
      ltp,
      chgPct,
      iv: Number(rowIv.toFixed(1)),
      ivp: Math.round(rowIvp),
      pcr: Number(rowPcr.toFixed(2)),
      oiChg: isActive ? activeOiChgPct : Number((chgPct * 4.2).toFixed(1)),
      buildup,
      isLiveSynced: isActive ? params.feedMode === 'LIVE' : Boolean(q),
      isActive,
    };
  });
}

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

  useEffect(() => {
    setSelectedStrikes(defaultSelected);
  }, [symbol, defaultSelected]);

  const chainStrikeSet = useMemo(() => new Set(chain.map((r) => r.strike)), [chain]);
  const validSelected = selectedStrikes.filter((s) => chainStrikeSet.has(s));
  const activeStrikes = validSelected.length > 0 ? validSelected : defaultSelected;

  const toggleStrike = (strike: number) => {
    setSelectedStrikes((prev) => {
      const filtered = prev.filter((s) => chainStrikeSet.has(s));
      if (filtered.includes(strike)) {
        return filtered.length > 1 ? filtered.filter((s) => s !== strike) : filtered;
      }
      return [...filtered.slice(-4), strike];
    });
  };

  const intradaySeries = useMemo(() => {
    const times = ['09:15', '10:00', '10:45', '11:30', '12:15', '13:00', '13:45', '14:30', '15:15'];
    return times.map((time, idx) => {
      const progress = (idx + 1) / times.length;
      const point: Record<string, string | number> = { time };
      for (const st of activeStrikes) {
        const row = chain.find((r) => r.strike === st);
        const endOi = row ? (sideType === 'CE' ? row.call.oi : row.put.oi) : 0;
        const startOi = Math.max(
          endOi - (row ? (sideType === 'CE' ? row.call.oiChange : row.put.oiChange) : 0),
          0
        );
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
        {chain.slice(0, 17).map((r) => {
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

  useEffect(() => {
    setSelectedStrike(atm);
  }, [symbol, atm]);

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
  const atmIdx = chain.findIndex((r) => r.strike === atm);
  const straddleRow = atmIdx >= 0 ? chain[atmIdx] : chain[0];
  const strangleCall =
    atmIdx >= 0
      ? chain[Math.min(chain.length - 1, atmIdx + 2)]
      : chain[chain.length - 1];
  const stranglePut =
    atmIdx >= 0 ? chain[Math.max(0, atmIdx - 2)] : chain[0];

  const atmStraddlePrice = straddleRow
    ? Number((straddleRow.call.ltp + straddleRow.put.ltp).toFixed(2))
    : 0;
  const stranglePrice =
    strangleCall && stranglePut
      ? Number((strangleCall.call.ltp + stranglePut.put.ltp).toFixed(2))
      : 0;

  const strangleLabel =
    stranglePut && strangleCall
      ? `${stranglePut.strike}PE+${strangleCall.strike}CE`
      : 'OTM Strangle';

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
            Track combined ATM Straddle ({atm} CE+PE) and {strangleLabel} Strangle premium decay intraday.
          </p>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs">
          <span>
            {atm} Straddle:{' '}
            <strong className="text-blue-600">₹{atmStraddlePrice.toFixed(2)}</strong>
          </span>
          <span>
            {strangleLabel}:{' '}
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
            <Line type="monotone" dataKey="strangle" name={`${strangleLabel} (₹)`} stroke="#EA580C" strokeWidth={2.5} />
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

interface StockDataViewProps {
  activeSymbol?: string;
  spot?: number;
  prevClose?: number;
  pcr?: number;
  chain?: OptionChainRow[];
  instruments?: FnoInstrument[];
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  feedMode?: FeedMode;
  liveStatus?: LiveConnectionStatus;
  onSyncSymbols?: (symbols: string[]) => void;
  onOpenIndexChain: (sym: string) => void;
}

export const StockDataView: React.FC<StockDataViewProps> = ({
  activeSymbol,
  spot,
  prevClose,
  pcr,
  chain,
  instruments,
  liveQuotesBySymbol,
  feedMode = 'MOCK',
  liveStatus = 'MOCK',
  onSyncSymbols,
  onOpenIndexChain,
}) => {
  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'ALL' | 'INDEX' | 'SYNCED'>('ALL');
  const [isSyncing, setIsSyncing] = useState(false);

  const explorerRows = useMemo(
    () =>
      buildExplorerRows({
        activeSymbol,
        spot,
        prevClose,
        pcr,
        chain,
        instruments,
        liveQuotesBySymbol,
        feedMode,
      }),
    [activeSymbol, spot, prevClose, pcr, chain, instruments, liveQuotesBySymbol, feedMode]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return explorerRows.filter((item) => {
      if (segmentFilter === 'INDEX' && !item.sector.includes('Index')) return false;
      if (segmentFilter === 'SYNCED' && !item.isLiveSynced) return false;
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q)
      );
    });
  }, [explorerRows, query, segmentFilter]);

  const syncedCount = useMemo(
    () => explorerRows.filter((r) => r.isLiveSynced).length,
    [explorerRows]
  );

  const visibleRows = filtered.slice(0, 80);

  const handleSyncVisible = () => {
    if (!onSyncSymbols) return;
    setIsSyncing(true);
    onSyncSymbols(visibleRows.slice(0, 24).map((r) => r.symbol));
    window.setTimeout(() => setIsSyncing(false), 900);
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900">
              F&amp;O Stock &amp; Index Data Explorer ({explorerRows.length} Symbols)
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                feedMode === 'LIVE'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border border-slate-200 bg-slate-100 text-slate-600'
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {feedMode === 'LIVE'
                ? `${syncedCount} LIVE (${liveStatus === 'CONNECTED' ? 'WS' : 'REST'})`
                : 'MOCK SIM'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Live Spot, % Change, ATM IV, PCR &amp; Open Interest buildup synced from backend feed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
            {(
              [
                ['ALL', 'All F&O'],
                ['INDEX', 'Indices'],
                ['SYNCED', `Live (${syncedCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSegmentFilter(k)}
                className={`rounded px-2 py-1 font-semibold ${
                  segmentFilter === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {onSyncSymbols && (
            <button
              type="button"
              onClick={handleSyncVisible}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync Quotes</span>
            </button>
          )}

          <div className="flex items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter symbol or sector..."
              className="w-40 bg-transparent text-xs text-slate-800 focus:outline-none"
            />
          </div>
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
            {visibleRows.map((item) => (
              <tr
                key={item.symbol}
                className={`hover:bg-slate-50 ${item.isActive ? 'bg-blue-50/35' : ''}`}
              >
                <td className="px-4 py-2.5 font-sans font-bold text-slate-900">
                  <div className="flex items-center gap-1.5">
                    <span>{item.symbol}</span>
                    {item.isLiveSynced && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                        title="Synced live quote"
                      />
                    )}
                  </div>
                </td>
                <td className="px-4 py-2.5 font-sans text-slate-500">{item.sector}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                  {item.ltp.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-semibold ${
                    item.chgPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {item.chgPct >= 0 ? '+' : ''}
                  {item.chgPct.toFixed(2)}%
                </td>
                <td className="px-4 py-2.5 text-right text-slate-700">{item.iv.toFixed(1)}%</td>
                <td className="px-4 py-2.5 text-right text-slate-700">{item.ivp}</td>
                <td className="px-4 py-2.5 text-right text-slate-700">{item.pcr.toFixed(2)}</td>
                <td className="px-4 py-2.5 font-sans">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      item.buildup.includes('Long Buildup') ||
                      item.buildup.includes('Short Covering') ||
                      item.buildup.includes('Support')
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {item.buildup}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right font-sans">
                  <button
                    type="button"
                    onClick={() => onOpenIndexChain(item.symbol)}
                    className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    Open Chain
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

interface ScreenerViewProps {
  activeSymbol?: string;
  spot?: number;
  prevClose?: number;
  pcr?: number;
  chain?: OptionChainRow[];
  instruments?: FnoInstrument[];
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  feedMode?: FeedMode;
}

export const ScreenerView: React.FC<ScreenerViewProps> = ({
  activeSymbol,
  spot,
  prevClose,
  pcr,
  chain,
  instruments,
  liveQuotesBySymbol,
  feedMode,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'LONG_BUILDUP' | 'SHORT_COVERING' | 'HIGH_IVP'>('ALL');

  const universe = useMemo(
    () =>
      buildExplorerRows({
        activeSymbol,
        spot,
        prevClose,
        pcr,
        chain,
        instruments,
        liveQuotesBySymbol,
        feedMode,
      }).slice(0, 30),
    [activeSymbol, spot, prevClose, pcr, chain, instruments, liveQuotesBySymbol, feedMode]
  );

  const rows = universe.filter((item) => {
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

interface TechnicalSignalsViewProps {
  symbol: string;
  spot: number;
  prevClose?: number;
  pcr: number;
  feedMode?: FeedMode;
  feedConfig?: FeedConfig;
}

export const TechnicalSignalsView: React.FC<TechnicalSignalsViewProps> = ({
  symbol,
  spot,
  pcr,
  feedMode = 'MOCK',
  feedConfig,
}) => {
  const [timeframe, setTimeframe] = useState<'5m' | '15m' | '1H' | '1D'>('15m');
  const [liveBars, setLiveBars] = useState<CandleBar[] | null>(null);
  const [isLoadingBars, setIsLoadingBars] = useState(false);

  useEffect(() => {
    if (feedMode !== 'LIVE' || !feedConfig?.restUrl) {
      setLiveBars(null);
      return;
    }

    const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
    if (!cleanBase) {
      setLiveBars(null);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3500);
    setIsLoadingBars(true);

    const headers = buildBackendHeaders(feedConfig.apiToken);
    const tfParam: CandleTimeframe = timeframe;
    const url = `${cleanBase}/api/candles?symbol=${encodeURIComponent(
      symbol
    )}&instrument=SPOT&interval=${encodeURIComponent(tfParam)}`;

    fetch(url, { credentials: 'include', headers, signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((json) => {
        window.clearTimeout(timeout);
        if (!json) {
          setLiveBars(null);
          return;
        }
        const parsed = parseBackendCandlesResponse(json, tfParam);
        setLiveBars(parsed.bars.length > 0 ? parsed.bars : null);
      })
      .catch(() => {
        window.clearTimeout(timeout);
        setLiveBars(null);
      })
      .finally(() => setIsLoadingBars(false));

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [symbol, timeframe, feedMode, feedConfig?.restUrl, feedConfig?.apiToken]);

  const bars = useMemo(() => {
    if (liveBars && liveBars.length >= 20) {
      const updated = [...liveBars];
      const last = updated[updated.length - 1];
      if (spot > 0 && last) {
        updated[updated.length - 1] = {
          ...last,
          close: spot,
          high: Math.max(last.high, spot),
          low: Math.min(last.low, spot),
        };
      }
      return updated;
    }
    return generateFallbackCandles(spot, `${symbol}-TECH-${timeframe}`, timeframe, false);
  }, [liveBars, spot, symbol, timeframe]);

  const indicators = useMemo(() => {
    const closes = bars.map((b) => b.close);
    const lastPrice = spot > 0 ? spot : closes[closes.length - 1] || 0;
    const rsiArr = computeRSIValues(bars, 14, 'close');
    const rsi = rsiArr[rsiArr.length - 1] ?? 50;
    const rsiState = rsi >= 65 ? 'Bullish' : rsi <= 35 ? 'Bearish' : 'Neutral';

    const ema12 = computeEMAFromValues(closes, 12);
    const ema26 = computeEMAFromValues(closes, 26);
    const macdVal =
      (ema12[ema12.length - 1] ?? lastPrice) - (ema26[ema26.length - 1] ?? lastPrice);

    const ema20 = computeEMAFromValues(closes, 20);
    const ema50 = computeEMAFromValues(closes, 50);
    const lastEma20 = ema20[ema20.length - 1] ?? lastPrice;
    const lastEma50 = ema50[ema50.length - 1] ?? lastPrice;

    const vwapArr = computeVWAPValues(bars);
    const lastVwap = vwapArr[vwapArr.length - 1] ?? lastPrice;

    // Simple ATR(10) band Supertrend level
    const recent = bars.slice(-11);
    let trSum = 0;
    for (let i = 1; i < recent.length; i++) {
      const curr = recent[i];
      const prevCloseBar = recent[i - 1].close;
      const tr = Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prevCloseBar),
        Math.abs(curr.low - prevCloseBar)
      );
      trSum += tr;
    }
    const atr = recent.length > 1 ? trSum / (recent.length - 1) : lastPrice * 0.005;
    const isUptrend = lastPrice >= lastEma20;
    const supertrendLevel = isUptrend
      ? lastPrice - 2.2 * atr
      : lastPrice + 2.2 * atr;

    return [
      {
        name: 'RSI (14)',
        value: rsi.toFixed(1),
        state: rsiState,
      },
      {
        name: 'MACD (12,26)',
        value: `${macdVal >= 0 ? '+' : ''}${macdVal.toFixed(2)}`,
        state: macdVal >= 0 ? 'Bullish' : 'Bearish',
      },
      {
        name: 'EMA 20 vs 50',
        value: `${lastEma20.toFixed(1)} / ${lastEma50.toFixed(1)}`,
        state: lastEma20 >= lastEma50 ? 'Bullish' : 'Bearish',
      },
      {
        name: 'Supertrend (10,3)',
        value: supertrendLevel.toFixed(2),
        state: isUptrend ? 'Bullish (Buy)' : 'Sell',
      },
      {
        name: 'VWAP Intraday',
        value: lastVwap.toFixed(2),
        state: lastPrice >= lastVwap ? 'Above VWAP (Bullish)' : 'Below VWAP (Bearish)',
      },
      {
        name: 'PCR Derivative Bias',
        value: pcr.toFixed(2),
        state: pcr >= 1.05 ? 'Bullish' : pcr <= 0.85 ? 'Bearish' : 'Neutral',
      },
    ];
  }, [bars, spot, pcr]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-blue-600" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold text-slate-900">
                Technical Signals — {symbol} ({timeframe})
              </h2>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                  liveBars && liveBars.length > 0
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {isLoadingBars
                  ? 'LOADING...'
                  : liveBars && liveBars.length > 0
                  ? 'LIVE CANDLES'
                  : 'SPOT ANCHORED'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Oscillators, EMA crossovers, VWAP &amp; Supertrend synced with live spot{' '}
              {spot.toFixed(2)}.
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
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">{ind.value}</span>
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

interface MarketAnalysisViewProps {
  symbol: string;
  spot: number;
  prevClose?: number;
  indiaVix: number;
  pcr: number;
  maxPain: number;
  instruments?: FnoInstrument[];
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  feedMode?: FeedMode;
}

export const MarketAnalysisView: React.FC<MarketAnalysisViewProps> = ({
  symbol,
  spot,
  prevClose,
  indiaVix,
  pcr,
  maxPain,
  instruments,
  liveQuotesBySymbol,
  feedMode = 'MOCK',
}) => {
  const breadth = useMemo(() => {
    const rows = buildExplorerRows({
      activeSymbol: symbol,
      spot,
      prevClose,
      pcr,
      instruments,
      liveQuotesBySymbol,
      feedMode,
    });
    let advances = 0;
    let declines = 0;
    for (const r of rows) {
      if (r.chgPct >= 0) advances += 1;
      else declines += 1;
    }
    const total = Math.max(advances + declines, 1);
    const advPct = Math.round((advances / total) * 100);
    return { advances, declines, advPct, total };
  }, [symbol, spot, prevClose, pcr, instruments, liveQuotesBySymbol, feedMode]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <BarChart2 className="h-4 w-4 text-blue-600" />
        <h2 className="font-display text-sm font-bold text-slate-900">
          Market Analysis &amp; Breadth Snapshot — {symbol}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold text-slate-700">
            NSE F&amp;O Breadth ({breadth.total} Tracked)
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-xs">
            <span className="font-bold text-emerald-600">Advances: {breadth.advances}</span>
            <span className="font-bold text-rose-600">Declines: {breadth.declines}</span>
          </div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-rose-200">
            <div
              className="bg-emerald-500 transition-all"
              style={{ width: `${breadth.advPct}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {breadth.advances >= breadth.declines
              ? `Positive breadth (${breadth.advPct}% advancing) supporting ${symbol}.`
              : `Cautious breadth (${100 - breadth.advPct}% declining) across F&O constituents.`}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold text-slate-700">Volatility Regime</div>
          <div className="mt-2 font-mono text-lg font-bold text-slate-900">
            INDIA VIX {indiaVix.toFixed(2)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {indiaVix >= 18
              ? 'Elevated VIX regime. Defined-risk credit spreads & wider wings help manage tail moves.'
              : 'Moderate volatility regime. Defined-risk spreads & iron condors retain positive theta carry.'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs font-semibold text-slate-700">
            {symbol} Derivatives Positioning
          </div>
          <div className="mt-2 space-y-1 font-mono text-xs text-slate-800">
            <div>Spot: <strong>{spot.toFixed(2)}</strong></div>
            <div>PCR: <strong>{pcr.toFixed(2)}</strong></div>
            <div>Max Pain: <strong>{maxPain.toLocaleString('en-IN')}</strong></div>
          </div>
        </div>
      </div>
    </section>
  );
};

export const StockMarketCalendarView: React.FC<{
  symbol?: string;
  expiries: ExpiryOption[];
}> = ({ symbol = 'NIFTY', expiries }) => {
  const events = [
    ...expiries.map((e) => ({
      date: e.shortLabel,
      title: `${symbol} ${e.isMonthly ? 'Monthly' : 'Weekly'} F&O Expiry`,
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
          {symbol} Expiry &amp; Macro Calendar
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

interface HeatmapViewProps {
  activeSymbol?: string;
  spot?: number;
  prevClose?: number;
  pcr?: number;
  chain?: OptionChainRow[];
  instruments?: FnoInstrument[];
  liveQuotesBySymbol?: Record<string, LiveQuoteSnapshot>;
  feedMode?: FeedMode;
  onSyncSymbols?: (symbols: string[]) => void;
  onOpenIndexChain: (sym: string) => void;
}

export const HeatmapView: React.FC<HeatmapViewProps> = ({
  activeSymbol,
  spot,
  prevClose,
  pcr,
  chain,
  instruments,
  liveQuotesBySymbol,
  feedMode = 'MOCK',
  onSyncSymbols,
  onOpenIndexChain,
}) => {
  const [filterMode, setFilterMode] = useState<'TOP' | 'INDICES' | 'SYNCED'>('TOP');

  const explorerRows = useMemo(
    () =>
      buildExplorerRows({
        activeSymbol,
        spot,
        prevClose,
        pcr,
        chain,
        instruments,
        liveQuotesBySymbol,
        feedMode,
      }),
    [activeSymbol, spot, prevClose, pcr, chain, instruments, liveQuotesBySymbol, feedMode]
  );

  const tiles = useMemo(() => {
    if (filterMode === 'INDICES') {
      return explorerRows.filter((r) => r.sector.includes('Index'));
    }
    if (filterMode === 'SYNCED') {
      const synced = explorerRows.filter((r) => r.isLiveSynced);
      return synced.length > 0 ? synced : explorerRows.slice(0, 24);
    }
    return explorerRows.slice(0, 24);
  }, [explorerRows, filterMode]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-orange-500" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              NSE F&amp;O Sector &amp; Stock Heatmap
            </h2>
            <p className="text-xs text-slate-500">
              Live price change % &amp; OI buildup. Click any tile to open its Option Chain.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
            {(
              [
                ['TOP', 'Top 24 F&O'],
                ['INDICES', 'Indices'],
                ['SYNCED', 'Live Synced'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterMode(k)}
                className={`rounded px-2 py-1 font-semibold ${
                  filterMode === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {onSyncSymbols && (
            <button
              type="button"
              onClick={() => onSyncSymbols(tiles.map((t) => t.symbol))}
              className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-700 hover:bg-blue-100"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Sync</span>
            </button>
          )}

          <span className="inline-flex items-center gap-1 text-emerald-700">
            <TrendingUp className="h-3.5 w-3.5" /> Bullish
          </span>
          <span className="inline-flex items-center gap-1 text-rose-700">
            <TrendingDown className="h-3.5 w-3.5" /> Bearish
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {tiles.map((item) => {
          const pos = item.chgPct >= 0;
          const strong = Math.abs(item.chgPct) >= 1.5;
          const tileClass = pos
            ? strong
              ? 'border-emerald-300 bg-emerald-100 text-emerald-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : strong
            ? 'border-rose-300 bg-rose-100 text-rose-950'
            : 'border-rose-200 bg-rose-50 text-rose-900';

          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => onOpenIndexChain(item.symbol)}
              className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3 text-left transition-transform hover:scale-[1.01] ${tileClass} ${
                item.isActive ? 'ring-2 ring-blue-500' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-xs font-bold">{item.symbol}</span>
                  {item.isLiveSynced && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  )}
                </div>
                <span className="text-[10px] opacity-75">{item.sector}</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono">
                <span className="text-xs font-semibold">
                  {item.ltp.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
                <span className="text-sm font-bold">
                  {pos ? '+' : ''}
                  {item.chgPct.toFixed(2)}%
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
