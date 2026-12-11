import { FnoInstrument } from '../data/fnoInstruments';
import { FeedConfig, FeedMode } from '../types/options';
import {
  ALL_TIMEFRAMES,
  CandleTimeframe,
  ScannerChartIndicatorSpec,
} from './chartEngine';
import { buildBackendHeaders, normalizeRestBaseUrl } from './backendConfig';

export type ScannerTimeframe = '1m' | '3m' | '5m' | '15m' | '30m' | '1H' | '1D' | '1W' | '1M';
export type ScannerSegment = 'FNO_STOCKS' | 'FNO_INDICES' | 'FNO_ALL';
export type ScannerMatchMode = 'ALL' | 'ANY' | 'CUSTOM';
export type OperandKind = 'indicator' | 'number';

export type ScannerMetric =
  | 'close'
  | 'open'
  | 'high'
  | 'low'
  | 'volume'
  | 'range'
  | 'ema'
  | 'sma'
  | 'rsi'
  | 'vwap'
  | 'atr'
  | 'bb_upper'
  | 'bb_lower'
  | 'hh'
  | 'll'
  | 'max_high'
  | 'min_low'
  | 'avg_volume'
  | 'volume_ratio'
  | 'pct_change';

export type BackendOperator =
  | 'gt'
  | 'lt'
  | 'gte'
  | 'lte'
  | 'eq'
  | 'neq'
  | 'crosses_above'
  | 'crosses_below';

export interface ScannerOperand {
  kind: OperandKind;
  timeframe: ScannerTimeframe;
  metric: ScannerMetric | string;
  period: number;
  offset: number;
  value: number;
  multiplier: number;
  add: number;
}

export interface ScannerCondition {
  id: string;
  enabled: boolean;
  logic_to_next: 'AND' | 'OR';
  left: ScannerOperand;
  operator: BackendOperator;
  right: ScannerOperand;
}

export interface BackendScannerPreset {
  id: string;
  name: string;
  description?: string;
  segment: ScannerSegment;
  match_mode: ScannerMatchMode;
  limit?: number;
  conditions: ScannerCondition[];
  isBackend?: boolean;
}

export interface SavedScannerPreset {
  id: string;
  name: string;
  segment: ScannerSegment;
  match_mode: ScannerMatchMode;
  limit: number;
  conditions: ScannerCondition[];
  createdAt: string;
}

export interface ScannerMatchRow {
  symbol: string;
  name?: string;
  segment?: string;
  ltp: number;
  prevClose?: number;
  chgPct: number;
  volume: number;
  rangeToday?: number;
  range1d?: number;
  signal: string;
  pattern: string;
  metricsSummary?: string;
  extraMetrics?: Array<{ key: string; value: number | string }>;
  source: 'BACKEND' | 'LOCAL';
}

export interface ScannerPresetsResult {
  presets: BackendScannerPreset[];
  source: 'BACKEND' | 'BUILTIN';
  errorNote?: string;
}

export interface ScannerRunResult {
  matches: ScannerMatchRow[];
  source: 'BACKEND' | 'LOCAL';
  backendReachable?: boolean;
  backendSource?: string;
  timeframesUsed?: string[];
  matchedCount?: number;
  scannedCount: number;
  universeSize?: number;
  partial?: boolean;
  elapsedMs?: number;
  errorNote?: string;
}

export const SCANNER_TIMEFRAMES: ScannerTimeframe[] = [
  '1m',
  '3m',
  '5m',
  '15m',
  '30m',
  '1H',
  '1D',
  '1W',
  '1M',
];

export const SCANNER_SEGMENTS: Array<{ value: ScannerSegment; label: string }> = [
  { value: 'FNO_STOCKS', label: 'F&O Stocks (FNO_STOCKS)' },
  { value: 'FNO_INDICES', label: 'F&O Indices (FNO_INDICES)' },
  { value: 'FNO_ALL', label: 'All NSE F&O (FNO_ALL)' },
];

export const SCANNER_METRICS: Array<{
  value: ScannerMetric;
  label: string;
  usesPeriod: boolean;
  defaultPeriod: number;
}> = [
  { value: 'close', label: 'Close', usesPeriod: false, defaultPeriod: 1 },
  { value: 'open', label: 'Open', usesPeriod: false, defaultPeriod: 1 },
  { value: 'high', label: 'High', usesPeriod: false, defaultPeriod: 1 },
  { value: 'low', label: 'Low', usesPeriod: false, defaultPeriod: 1 },
  { value: 'volume', label: 'Volume', usesPeriod: false, defaultPeriod: 1 },
  { value: 'range', label: 'Range (H - L)', usesPeriod: true, defaultPeriod: 20 },
  { value: 'ema', label: 'EMA', usesPeriod: true, defaultPeriod: 20 },
  { value: 'sma', label: 'SMA', usesPeriod: true, defaultPeriod: 50 },
  { value: 'rsi', label: 'RSI', usesPeriod: true, defaultPeriod: 14 },
  { value: 'vwap', label: 'VWAP', usesPeriod: false, defaultPeriod: 1 },
  { value: 'atr', label: 'ATR', usesPeriod: true, defaultPeriod: 14 },
  { value: 'bb_upper', label: 'Bollinger Upper', usesPeriod: true, defaultPeriod: 20 },
  { value: 'bb_lower', label: 'Bollinger Lower', usesPeriod: true, defaultPeriod: 20 },
  { value: 'hh', label: 'Highest High (HH)', usesPeriod: true, defaultPeriod: 20 },
  { value: 'll', label: 'Lowest Low (LL)', usesPeriod: true, defaultPeriod: 20 },
  { value: 'max_high', label: 'Max High', usesPeriod: true, defaultPeriod: 20 },
  { value: 'min_low', label: 'Min Low', usesPeriod: true, defaultPeriod: 20 },
  { value: 'avg_volume', label: 'Avg Volume', usesPeriod: true, defaultPeriod: 20 },
  { value: 'volume_ratio', label: 'Volume Ratio', usesPeriod: true, defaultPeriod: 10 },
  { value: 'pct_change', label: '% Change', usesPeriod: false, defaultPeriod: 1 },
];

export const SCANNER_OPERATORS: Array<{
  value: BackendOperator;
  label: string;
  symbolLabel: string;
}> = [
  { value: 'gt', label: 'Greater than (>)', symbolLabel: '>' },
  { value: 'lt', label: 'Less than (<)', symbolLabel: '<' },
  { value: 'gte', label: 'Greater / Equal (>=)', symbolLabel: '>=' },
  { value: 'lte', label: 'Less / Equal (<=)', symbolLabel: '<=' },
  { value: 'eq', label: 'Equals (==)', symbolLabel: '==' },
  { value: 'neq', label: 'Not Equal (!=)', symbolLabel: '!=' },
  { value: 'crosses_above', label: 'Crosses Above', symbolLabel: 'Crosses ↑' },
  { value: 'crosses_below', label: 'Crosses Below', symbolLabel: 'Crosses ↓' },
];

export function metricUsesPeriod(metric: string): boolean {
  const found = SCANNER_METRICS.find((m) => m.value === metric);
  return found ? found.usesPeriod : true;
}

export function defaultPeriodForMetric(metric: string): number {
  const found = SCANNER_METRICS.find((m) => m.value === metric);
  return found ? found.defaultPeriod : 20;
}

export function makeOperand(overrides?: Partial<ScannerOperand>): ScannerOperand {
  return {
    kind: 'indicator',
    timeframe: '1D',
    metric: 'close',
    period: 20,
    offset: 0,
    value: 0,
    multiplier: 1.0,
    add: 0.0,
    ...overrides,
  };
}

export function makeScannerCondition(
  overrides?: Partial<ScannerCondition>
): ScannerCondition {
  return {
    id: `cond-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    enabled: true,
    logic_to_next: 'AND',
    left: makeOperand({ metric: 'close', period: 20, offset: 0 }),
    operator: 'gt',
    right: makeOperand({ metric: 'ema', period: 20, offset: 0 }),
    ...overrides,
  };
}

export const BUILTIN_SCANNER_PRESETS: BackendScannerPreset[] = [
  {
    id: 'builtin-w-pattern-15m',
    name: 'W-Pattern Breakout + Volume (15m)',
    description:
      '6 bars ago Low < 4 bars ago High, Higher Low dip, Close breakout above neck High with volume surge',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-wp-1',
        left: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 6 }),
        operator: 'lt',
        right: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 4 }),
      }),
      makeScannerCondition({
        id: 'b-wp-2',
        left: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 4 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 2 }),
      }),
      makeScannerCondition({
        id: 'b-wp-3',
        left: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 1 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 2 }),
      }),
      makeScannerCondition({
        id: 'b-wp-4',
        left: makeOperand({ timeframe: '15m', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 4 }),
      }),
      makeScannerCondition({
        id: 'b-wp-5',
        left: makeOperand({ timeframe: '15m', metric: 'volume', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'volume', period: 1, offset: 1 }),
      }),
    ],
  },
  {
    id: 'builtin-m-pattern-15m',
    name: 'M-Pattern Breakdown + Volume (15m)',
    description:
      '6 bars ago High > 4 bars ago Low, Lower High peak, Close breakdown below neck Low with volume surge',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-mp-1',
        left: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 6 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 4 }),
      }),
      makeScannerCondition({
        id: 'b-mp-2',
        left: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 4 }),
        operator: 'lt',
        right: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 2 }),
      }),
      makeScannerCondition({
        id: 'b-mp-3',
        left: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 1 }),
        operator: 'lt',
        right: makeOperand({ timeframe: '15m', metric: 'high', period: 1, offset: 2 }),
      }),
      makeScannerCondition({
        id: 'b-mp-4',
        left: makeOperand({ timeframe: '15m', metric: 'close', period: 1, offset: 0 }),
        operator: 'lt',
        right: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 4 }),
      }),
      makeScannerCondition({
        id: 'b-mp-5',
        left: makeOperand({ timeframe: '15m', metric: 'volume', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'volume', period: 1, offset: 1 }),
      }),
    ],
  },
  {
    id: 'builtin-fall-from-20d-hh',
    name: '8%–10% Fall from 20D High + Reversal',
    description:
      '10%+ pullback from 20-day Highest High (HH 20 * 0.90) with green reversal candle & higher volume',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-fh-1',
        left: makeOperand({ timeframe: '1D', metric: 'close', period: 1, offset: 0 }),
        operator: 'lt',
        right: makeOperand({
          timeframe: '1D',
          metric: 'hh',
          period: 20,
          offset: 0,
          multiplier: 0.9,
        }),
      }),
      makeScannerCondition({
        id: 'b-fh-2',
        left: makeOperand({ timeframe: '1D', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '1D', metric: 'open', period: 1, offset: 0 }),
      }),
      makeScannerCondition({
        id: 'b-fh-3',
        left: makeOperand({ timeframe: '1D', metric: 'volume', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '1D', metric: 'volume', period: 1, offset: 1 }),
      }),
    ],
  },
  {
    id: 'builtin-15m-higher-low-dip',
    name: '15m Higher-Low Dip',
    description:
      'Rising 15m swing lows (Higher-Low structure) on a short-term red pullback candle',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-hl-1',
        left: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 1 }),
      }),
      makeScannerCondition({
        id: 'b-hl-2',
        left: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 1 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'low', period: 1, offset: 2 }),
      }),
      makeScannerCondition({
        id: 'b-hl-3',
        left: makeOperand({ timeframe: '15m', metric: 'close', period: 1, offset: 0 }),
        operator: 'lt',
        right: makeOperand({ timeframe: '15m', metric: 'open', period: 1, offset: 0 }),
      }),
    ],
  },
  {
    id: 'builtin-range-expansion',
    name: '20-Bar Range Expansion',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-re-1',
        left: makeOperand({ timeframe: '1D', metric: 'range', period: 20, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '1D', metric: 'range', period: 20, offset: 1 }),
      }),
      makeScannerCondition({
        id: 'b-re-2',
        left: makeOperand({ timeframe: '1D', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '1D', metric: 'ema', period: 20, offset: 0 }),
      }),
    ],
  },
  {
    id: 'builtin-ema20-breakout',
    name: 'Close > Prev High & EMA 20',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-eb-1',
        left: makeOperand({ timeframe: '1D', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '1D', metric: 'high', period: 1, offset: 1 }),
      }),
      makeScannerCondition({
        id: 'b-eb-2',
        left: makeOperand({ timeframe: '1D', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '1D', metric: 'ema', period: 20, offset: 0 }),
      }),
    ],
  },
  {
    id: 'builtin-volume-surge-2x',
    name: 'Volume Surge > 2x Avg(20)',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-vs-1',
        left: makeOperand({ timeframe: '15m', metric: 'volume', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({
          timeframe: '15m',
          metric: 'avg_volume',
          period: 20,
          offset: 1,
          multiplier: 2.0,
        }),
      }),
      makeScannerCondition({
        id: 'b-vs-2',
        left: makeOperand({ timeframe: '15m', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'open', period: 1, offset: 0 }),
      }),
    ],
  },
  {
    id: 'builtin-rsi-momentum',
    name: 'RSI(14) > 60 & Above VWAP',
    segment: 'FNO_ALL',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-rsi-1',
        left: makeOperand({ timeframe: '15m', metric: 'rsi', period: 14, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ kind: 'number', value: 60 }),
      }),
      makeScannerCondition({
        id: 'b-rsi-2',
        left: makeOperand({ timeframe: '15m', metric: 'close', period: 1, offset: 0 }),
        operator: 'gt',
        right: makeOperand({ timeframe: '15m', metric: 'vwap', period: 1, offset: 0 }),
      }),
    ],
  },
  {
    id: 'builtin-golden-ema-cross',
    name: 'EMA(20) Crosses Above EMA(50)',
    segment: 'FNO_STOCKS',
    match_mode: 'ALL',
    limit: 50,
    conditions: [
      makeScannerCondition({
        id: 'b-gc-1',
        left: makeOperand({ timeframe: '1D', metric: 'ema', period: 20, offset: 0 }),
        operator: 'crosses_above',
        right: makeOperand({ timeframe: '1D', metric: 'ema', period: 50, offset: 0 }),
      }),
    ],
  },
];

const SAVED_SCANNERS_STORAGE_KEY = 'option_chalisa_chartink_scanners_v2';

function normalizeOperator(raw: unknown): BackendOperator {
  const s = String(raw ?? 'gt').trim().toLowerCase();
  switch (s) {
    case '>':
    case 'gt':
      return 'gt';
    case '<':
    case 'lt':
      return 'lt';
    case '>=':
    case 'gte':
      return 'gte';
    case '<=':
    case 'lte':
      return 'lte';
    case '==':
    case '=':
    case 'eq':
      return 'eq';
    case '!=':
    case 'neq':
      return 'neq';
    case 'crosses_above':
    case 'cross_above':
      return 'crosses_above';
    case 'crosses_below':
    case 'cross_below':
      return 'crosses_below';
    default:
      return 'gt';
  }
}

function normalizeTimeframe(raw: unknown): ScannerTimeframe {
  const s = String(raw ?? '1D').trim();
  if (s === '1M' || s.toUpperCase() === '1MO' || s.toUpperCase() === 'MONTH') {
    return '1M';
  }
  if (SCANNER_TIMEFRAMES.includes(s as ScannerTimeframe)) {
    return s as ScannerTimeframe;
  }
  const upper = s.toUpperCase();
  if (upper === '1H' || upper === '60M' || upper === '1HR') return '1H';
  if (upper === '1D' || upper === 'D' || upper === 'DAY') return '1D';
  if (upper === '1W' || upper === 'W' || upper === 'WEEK') return '1W';
  const lower = s.toLowerCase();
  if (lower === '1m' || lower === '3m' || lower === '5m' || lower === '15m' || lower === '30m') {
    return lower as ScannerTimeframe;
  }
  return '1D';
}

function normalizeSegment(raw: unknown): ScannerSegment {
  const s = String(raw ?? 'FNO_STOCKS').trim().toUpperCase();
  if (s === 'FNO_INDICES' || s === 'INDICES') return 'FNO_INDICES';
  if (s === 'FNO_ALL' || s === 'ALL') return 'FNO_ALL';
  return 'FNO_STOCKS';
}

function normalizeMatchMode(raw: unknown): ScannerMatchMode {
  const s = String(raw ?? 'ALL').trim().toUpperCase();
  if (s === 'ANY' || s === 'OR') return 'ANY';
  if (s === 'CUSTOM') return 'CUSTOM';
  return 'ALL';
}

function normalizeOperand(raw: unknown): ScannerOperand {
  if (!raw || typeof raw !== 'object') {
    return makeOperand();
  }
  const o = raw as Record<string, unknown>;
  const kindRaw = String(o.kind ?? 'indicator').trim().toLowerCase();
  const kind: OperandKind =
    kindRaw === 'number' || kindRaw === 'constant' || kindRaw === 'value'
      ? 'number'
      : 'indicator';
  const periodNum = Number(o.period ?? 20);
  const offsetNum = Number(o.offset ?? 0);
  const valueNum = Number(o.value ?? 0);
  const multNum = Number(o.multiplier ?? 1.0);
  const addNum = Number(o.add ?? 0.0);

  return {
    kind,
    timeframe: normalizeTimeframe(o.timeframe),
    metric: String(o.metric ?? 'close').trim() || 'close',
    period: Number.isFinite(periodNum) && periodNum > 0 ? Math.round(periodNum) : 20,
    offset: Number.isFinite(offsetNum) && offsetNum >= 0 ? Math.round(offsetNum) : 0,
    value: Number.isFinite(valueNum) ? valueNum : 0,
    multiplier: Number.isFinite(multNum) ? multNum : 1.0,
    add: Number.isFinite(addNum) ? addNum : 0.0,
  };
}

export function normalizeCondition(
  raw: unknown,
  idx: number,
  prefix = 'cond'
): ScannerCondition {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const logicRaw = String(obj.logic_to_next ?? obj.connector ?? 'AND')
    .trim()
    .toUpperCase();
  return {
    id: `${prefix}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    logic_to_next: logicRaw === 'OR' ? 'OR' : 'AND',
    left: normalizeOperand(obj.left),
    operator: normalizeOperator(obj.operator),
    right: normalizeOperand(obj.right),
  };
}

export function loadSavedScanners(): SavedScannerPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_SCANNERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedScannerPreset =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          Array.isArray(item.conditions) &&
          item.conditions.length > 0
      )
      .map((item) => ({
        ...item,
        segment: normalizeSegment(item.segment),
        match_mode: normalizeMatchMode(item.match_mode),
        limit: Number.isFinite(Number(item.limit)) ? Number(item.limit) : 50,
        conditions: item.conditions.map((c, idx) =>
          normalizeCondition(c, idx, 'saved')
        ),
      }));
  } catch {
    return [];
  }
}

export function persistSavedScanners(list: SavedScannerPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_SCANNERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function formatOperandText(op: ScannerOperand): string {
  if (op.kind === 'number') {
    return String(op.value);
  }
  const periodStr = metricUsesPeriod(op.metric) ? `(${op.period})` : '';
  const offsetStr = op.offset > 0 ? `[${op.offset} ago]` : '[0]';
  let expr = `[${op.timeframe}] ${op.metric}${periodStr}${offsetStr}`;
  if (op.multiplier !== 1) {
    expr = `${op.multiplier} × ${expr}`;
  }
  if (op.add !== 0) {
    expr = `${expr} ${op.add > 0 ? '+' : '-'} ${Math.abs(op.add)}`;
  }
  return expr;
}

export function formatRuleExpression(
  conditions: ScannerCondition[],
  matchMode: ScannerMatchMode
): string {
  const active = conditions.filter((c) => c.enabled);
  if (active.length === 0) return 'No enabled conditions';
  return active
    .map((c, idx) => {
      const opSymbol =
        SCANNER_OPERATORS.find((o) => o.value === c.operator)?.symbolLabel ??
        c.operator;
      const line = `${formatOperandText(c.left)} ${opSymbol} ${formatOperandText(
        c.right
      )}`;
      if (idx === active.length - 1) return line;
      const connector =
        matchMode === 'ALL' ? 'AND' : matchMode === 'ANY' ? 'OR' : c.logic_to_next;
      return `${line} ${connector} `;
    })
    .join('');
}

function serializeOperandForBackend(op: ScannerOperand) {
  const periodNum = Number(op.period);
  const offsetNum = Number(op.offset);
  const valueNum = Number(op.value);
  const multNum = Number(op.multiplier);
  const addNum = Number(op.add);
  return {
    kind: op.kind === 'number' ? ('number' as const) : ('indicator' as const),
    timeframe: String(op.timeframe || '1D'),
    metric: String(op.metric || 'close'),
    period:
      Number.isFinite(periodNum) && periodNum >= 1
        ? Math.min(250, Math.round(periodNum))
        : 20,
    offset:
      Number.isFinite(offsetNum) && offsetNum >= 0
        ? Math.min(100, Math.round(offsetNum))
        : 0,
    value: Number.isFinite(valueNum) ? valueNum : 0,
    multiplier: Number.isFinite(multNum) ? multNum : 1.0,
    add: Number.isFinite(addNum) ? addNum : 0.0,
  };
}

export function buildScannerRunPayload(params: {
  segment: ScannerSegment;
  match_mode: ScannerMatchMode;
  limit: number;
  conditions: ScannerCondition[];
}) {
  const limitNum = Number(params.limit);
  return {
    segment: params.segment === 'FNO_ALL' ? 'ALL_FNO' : params.segment,
    match_mode: params.match_mode,
    limit:
      Number.isFinite(limitNum) && limitNum > 0
        ? Math.max(1, Math.min(250, Math.round(limitNum)))
        : 50,
    conditions: params.conditions.map((c) => ({
      enabled: Boolean(c.enabled),
      logic_to_next: c.logic_to_next === 'OR' ? ('OR' as const) : ('AND' as const),
      left: serializeOperandForBackend(c.left),
      operator: c.operator,
      right: serializeOperandForBackend(c.right),
    })),
  };
}

export async function fetchBackendScannerPresets(
  feedConfig: FeedConfig
): Promise<ScannerPresetsResult> {
  const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
  const headers = buildBackendHeaders(feedConfig.apiToken);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${cleanBase}/api/scanner/presets`, {
      credentials: 'include',
      headers,
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        presets: BUILTIN_SCANNER_PRESETS,
        source: 'BUILTIN',
        errorNote: `Backend /api/scanner/presets returned HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as Record<string, unknown>;
    const rawList = Array.isArray(json.presets)
      ? json.presets
      : Array.isArray(json)
      ? json
      : [];

    const parsed: BackendScannerPreset[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawConds = Array.isArray(obj.conditions) ? obj.conditions : [];
      if (rawConds.length === 0) continue;
      const id = String(obj.id ?? `backend-preset-${i}`).trim();
      const name = String(obj.name ?? `Preset ${i + 1}`).trim();
      parsed.push({
        id,
        name,
        description:
          typeof obj.description === 'string' ? obj.description : undefined,
        segment: normalizeSegment(obj.segment),
        match_mode: normalizeMatchMode(obj.match_mode),
        limit: Number.isFinite(Number(obj.limit)) ? Number(obj.limit) : 50,
        conditions: rawConds.map((c, cIdx) =>
          normalizeCondition(c, cIdx, id)
        ),
        isBackend: true,
      });
    }

    if (parsed.length > 0) {
      const existingNames = new Set(
        parsed.map((p) => p.name.trim().toLowerCase())
      );
      const existingIds = new Set(parsed.map((p) => p.id.trim().toLowerCase()));
      const extras = BUILTIN_SCANNER_PRESETS.filter(
        (b) =>
          !existingIds.has(b.id.toLowerCase()) &&
          !existingNames.has(b.name.trim().toLowerCase())
      );
      return { presets: [...parsed, ...extras], source: 'BACKEND' };
    }
    return { presets: BUILTIN_SCANNER_PRESETS, source: 'BUILTIN' };
  } catch (err) {
    return {
      presets: BUILTIN_SCANNER_PRESETS,
      source: 'BUILTIN',
      errorNote:
        err instanceof Error
          ? 'Backend presets unavailable — using built-in templates.'
          : undefined,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface BackendScannerMeta {
  metrics: Array<{
    value: string;
    label: string;
    usesPeriod?: boolean;
    defaultPeriod?: number;
  }>;
  source: 'BACKEND' | 'BUILTIN';
}

export async function fetchBackendScannerMeta(
  feedConfig: FeedConfig
): Promise<BackendScannerMeta> {
  const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
  const headers = buildBackendHeaders(feedConfig.apiToken);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${cleanBase}/api/scanner/meta`, {
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      return { metrics: [], source: 'BUILTIN' };
    }
    const json = (await res.json()) as Record<string, unknown>;
    const rawMetrics = Array.isArray(json.metrics) ? json.metrics : [];
    const parsedMetrics: BackendScannerMeta['metrics'] = [];

    for (const item of rawMetrics) {
      if (typeof item === 'string' && item.trim()) {
        parsedMetrics.push({ value: item.trim(), label: item.trim() });
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const val = String(obj.value ?? obj.id ?? obj.name ?? '').trim();
        if (!val) continue;
        const label = String(obj.label ?? obj.title ?? val).trim();
        const defP = Number(obj.default_period ?? obj.defaultPeriod);
        parsedMetrics.push({
          value: val,
          label,
          usesPeriod:
            typeof obj.uses_period === 'boolean'
              ? obj.uses_period
              : typeof obj.usesPeriod === 'boolean'
              ? obj.usesPeriod
              : undefined,
          defaultPeriod: Number.isFinite(defP) && defP >= 1 ? defP : undefined,
        });
      }
    }

    return { metrics: parsedMetrics, source: 'BACKEND' };
  } catch {
    return { metrics: [], source: 'BUILTIN' };
  } finally {
    window.clearTimeout(timer);
  }
}

// =========================================================================
// Offline / Local OHLCV + Indicator Evaluator Fallback
// =========================================================================

interface OhlcvBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hashStr(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) % 100000;
  }
  return h;
}

function generateDeterministicBars(
  inst: FnoInstrument,
  tf: ScannerTimeframe,
  idxInUniverse: number
): OhlcvBar[] {
  const count = 240;
  const seed = hashStr(`${inst.symbol}-${tf}`);
  const tfMult =
    tf === '1m'
      ? 0.0018
      : tf === '3m'
      ? 0.0024
      : tf === '5m'
      ? 0.003
      : tf === '15m'
      ? 0.0048
      : tf === '30m'
      ? 0.0062
      : tf === '1H'
      ? 0.008
      : tf === '1W'
      ? 0.022
      : tf === '1M'
      ? 0.036
      : 0.013;
  const volStep = inst.spot * tfMult;

  const closes = new Array<number>(count);
  closes[count - 1] = inst.spot;
  const driftBias =
    idxInUniverse % 5 === 0 ? -0.45 : idxInUniverse % 3 === 0 ? -0.52 : -0.49;

  for (let i = count - 2; i >= 0; i--) {
    const r = seededRand(seed + i * 11) + driftBias;
    closes[i] = Math.max(5, closes[i + 1] - r * volStep);
  }

  const baseVol = inst.category === 'INDEX' ? 420_000 : 1_850_000;
  const bars: OhlcvBar[] = [];
  for (let i = 0; i < count; i++) {
    const open = i === 0 ? closes[0] * 0.998 : closes[i - 1];
    const close = closes[i];
    const wickUp = Math.abs(seededRand(seed + i * 17)) * volStep * 0.65;
    const wickDown = Math.abs(seededRand(seed + i * 23)) * volStep * 0.65;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(1, Math.min(open, close) - wickDown);
    const volume = Math.round(baseVol * (0.6 + seededRand(seed + i * 31) * 0.9));
    bars.push({ open, high, low, close, volume });
  }

  // Inject distinct technical setups so offline testing returns varied matches
  const last = bars[count - 1];
  const prev = bars[count - 2];
  const avgRecentVol =
    bars.slice(count - 21, count - 1).reduce((s, b) => s + b.volume, 0) / 20;

  const slot = (idxInUniverse + hashStr(tf)) % 6;
  if (slot === 0) {
    // Bullish range expansion + volume spike + close > prev high
    prev.open = inst.spot * 0.992;
    prev.close = inst.spot * 0.988;
    prev.high = prev.open * 1.001;
    prev.low = prev.close * 0.998;
    last.open = prev.close * 0.999;
    last.close = inst.spot;
    last.high = Math.max(last.close * 1.004, prev.high * 1.004);
    last.low = Math.min(last.open * 0.997, prev.low);
    last.volume = Math.round(avgRecentVol * 2.45);
  } else if (slot === 1) {
    // Tight breakout Marubozu
    last.open = inst.spot * 0.984;
    last.close = inst.spot;
    last.high = last.close * 1.0005;
    last.low = last.open * 0.9995;
    last.volume = Math.round(avgRecentVol * 2.15);
  } else if (slot === 2) {
    // Hammer
    last.open = inst.spot * 0.996;
    last.close = inst.spot;
    last.high = last.close * 1.001;
    last.low = last.open - (last.close - last.open) * 3.1;
  } else if (slot === 3) {
    // M-Pattern Breakdown + Volume
    const b6 = bars[count - 7];
    const b4 = bars[count - 5];
    const b2 = bars[count - 3];
    b6.high = inst.spot * 1.022;
    b6.low = inst.spot * 1.012;
    b4.high = inst.spot * 1.014;
    b4.low = inst.spot * 1.006;
    b2.high = inst.spot * 1.02;
    b2.low = inst.spot * 1.011;
    prev.high = inst.spot * 1.015;
    prev.low = inst.spot * 1.007;
    prev.volume = Math.round(avgRecentVol * 1.15);
    last.open = inst.spot * 1.007;
    last.close = inst.spot;
    last.high = last.open * 1.001;
    last.low = last.close * 0.998;
    last.volume = Math.round(avgRecentVol * 2.1);
  } else if (slot === 4) {
    // W-Pattern Breakout + Volume
    const b6 = bars[count - 7];
    const b4 = bars[count - 5];
    const b2 = bars[count - 3];
    b6.low = inst.spot * 0.978;
    b6.high = inst.spot * 0.988;
    b4.high = inst.spot * 0.994;
    b4.low = inst.spot * 0.986;
    b2.low = inst.spot * 0.98;
    b2.high = inst.spot * 0.989;
    prev.low = inst.spot * 0.986;
    prev.high = inst.spot * 0.993;
    prev.volume = Math.round(avgRecentVol * 1.15);
    last.open = inst.spot * 0.993;
    last.close = inst.spot;
    last.high = last.close * 1.002;
    last.low = last.open * 0.999;
    last.volume = Math.round(avgRecentVol * 2.1);
  }

  return bars;
}

function computeEmaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const p = Math.max(1, period);
  const k = 2 / (p + 1);
  const out = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

function computeSmaSeries(values: number[], period: number): number[] {
  const p = Math.max(1, period);
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= p) sum -= values[i - p];
    out.push(sum / Math.min(i + 1, p));
  }
  return out;
}

function computeRsiSeries(closes: number[], period: number): number[] {
  const p = Math.max(2, period);
  const out = [50];
  let avgG = 0;
  let avgL = 0;
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    if (i <= p) {
      avgG += g / p;
      avgL += l / p;
    } else {
      avgG = (avgG * (p - 1) + g) / p;
      avgL = (avgL * (p - 1) + l) / p;
    }
    if (avgL === 0) out.push(avgG === 0 ? 50 : 100);
    else {
      const rs = avgG / avgL;
      out.push(100 - 100 / (1 + rs));
    }
  }
  return out;
}

function evaluateOperandAt(
  bars: OhlcvBar[],
  op: ScannerOperand,
  extraOffset = 0
): number {
  if (op.kind === 'number') {
    return op.value * op.multiplier + op.add;
  }
  const idx = bars.length - 1 - Math.max(0, op.offset + extraOffset);
  if (idx < 0 || idx >= bars.length) return Number.NaN;

  const bar = bars[idx];
  const closes = bars.map((b) => b.close);
  const vols = bars.map((b) => b.volume);
  const p = Math.max(1, op.period || 20);
  let raw = bar.close;

  switch (op.metric) {
    case 'close':
      raw = bar.close;
      break;
    case 'open':
      raw = bar.open;
      break;
    case 'high':
      raw = bar.high;
      break;
    case 'low':
      raw = bar.low;
      break;
    case 'volume':
      raw = bar.volume;
      break;
    case 'range': {
      const slice = bars.slice(Math.max(0, idx - p + 1), idx + 1);
      if (p <= 1) {
        raw = bar.high - bar.low;
      } else {
        const maxH = Math.max(...slice.map((b) => b.high));
        const minL = Math.min(...slice.map((b) => b.low));
        raw = maxH - minL;
      }
      break;
    }
    case 'ema':
      raw = computeEmaSeries(closes, p)[idx] ?? bar.close;
      break;
    case 'sma':
      raw = computeSmaSeries(closes, p)[idx] ?? bar.close;
      break;
    case 'rsi':
      raw = computeRsiSeries(closes, p)[idx] ?? 50;
      break;
    case 'vwap': {
      let pv = 0;
      let vv = 0;
      const start = Math.max(0, idx - 25);
      for (let j = start; j <= idx; j++) {
        const typ = (bars[j].high + bars[j].low + bars[j].close) / 3;
        const v = Math.max(bars[j].volume, 1);
        pv += typ * v;
        vv += v;
      }
      raw = vv > 0 ? pv / vv : bar.close;
      break;
    }
    case 'atr': {
      const start = Math.max(1, idx - p + 1);
      let trSum = 0;
      let trCount = 0;
      for (let j = start; j <= idx; j++) {
        const prevC = bars[j - 1].close;
        const tr = Math.max(
          bars[j].high - bars[j].low,
          Math.abs(bars[j].high - prevC),
          Math.abs(bars[j].low - prevC)
        );
        trSum += tr;
        trCount++;
      }
      raw = trCount > 0 ? trSum / trCount : bar.high - bar.low;
      break;
    }
    case 'bb_upper':
    case 'bb_lower': {
      const slice = closes.slice(Math.max(0, idx - p + 1), idx + 1);
      const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
      const sd = Math.sqrt(
        slice.reduce((a, b) => a + (b - mean) * (b - mean), 0) / slice.length
      );
      raw = op.metric === 'bb_upper' ? mean + 2 * sd : mean - 2 * sd;
      break;
    }
    case 'hh':
    case 'max_high': {
      const slice = bars.slice(Math.max(0, idx - p + 1), idx + 1);
      raw = Math.max(...slice.map((b) => b.high));
      break;
    }
    case 'll':
    case 'min_low': {
      const slice = bars.slice(Math.max(0, idx - p + 1), idx + 1);
      raw = Math.min(...slice.map((b) => b.low));
      break;
    }
    case 'avg_volume':
      raw = computeSmaSeries(vols, p)[idx] ?? bar.volume;
      break;
    case 'volume_ratio': {
      const avgV = computeSmaSeries(vols, p)[Math.max(0, idx - 1)] ?? bar.volume;
      raw = avgV > 0 ? bar.volume / avgV : 1;
      break;
    }
    case 'pct_change': {
      const prevC = bars[Math.max(0, idx - 1)].close;
      raw = prevC > 0 ? ((bar.close - prevC) / prevC) * 100 : 0;
      break;
    }
    default:
      raw = bar.close;
  }

  return raw * op.multiplier + op.add;
}

function evaluateConditionOnBars(
  inst: FnoInstrument,
  idxInUniverse: number,
  cond: ScannerCondition
): boolean {
  const leftBars = generateDeterministicBars(inst, cond.left.timeframe, idxInUniverse);
  const rightBars =
    cond.right.timeframe === cond.left.timeframe
      ? leftBars
      : generateDeterministicBars(inst, cond.right.timeframe, idxInUniverse);

  const lCurr = evaluateOperandAt(leftBars, cond.left, 0);
  const rCurr = evaluateOperandAt(rightBars, cond.right, 0);
  if (!Number.isFinite(lCurr) || !Number.isFinite(rCurr)) return false;

  switch (cond.operator) {
    case 'gt':
      return lCurr > rCurr;
    case 'lt':
      return lCurr < rCurr;
    case 'gte':
      return lCurr >= rCurr;
    case 'lte':
      return lCurr <= rCurr;
    case 'eq':
      return Math.abs(lCurr - rCurr) <= Math.max(Math.abs(rCurr) * 0.001, 0.01);
    case 'neq':
      return Math.abs(lCurr - rCurr) > Math.max(Math.abs(rCurr) * 0.001, 0.01);
    case 'crosses_above': {
      const lPrev = evaluateOperandAt(leftBars, cond.left, 1);
      const rPrev = evaluateOperandAt(rightBars, cond.right, 1);
      return Number.isFinite(lPrev) && Number.isFinite(rPrev) && lPrev <= rPrev && lCurr > rCurr;
    }
    case 'crosses_below': {
      const lPrev = evaluateOperandAt(leftBars, cond.left, 1);
      const rPrev = evaluateOperandAt(rightBars, cond.right, 1);
      return Number.isFinite(lPrev) && Number.isFinite(rPrev) && lPrev >= rPrev && lCurr < rCurr;
    }
  }
}

const STANDARD_MATCH_KEYS = new Set([
  'symbol',
  'tradingsymbol',
  'ticker',
  'name',
  'company_name',
  'segment',
  'ltp',
  'close',
  'last_price',
  'price',
  'prev_close',
  'previous_close',
  'chg_pct',
  'change_pct',
  'chgPct',
  'pchange',
  'volume',
  'vol',
  'traded_volume',
  'pattern',
  'candle_pattern',
  'matched_rules',
  'signal',
  'summary',
  'metrics',
]);

function formatMetricLabel(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function parseBackendRunResponse(raw: unknown): {
  matches: ScannerMatchRow[];
  backendSource?: string;
  timeframesUsed?: string[];
  matchedCount?: number;
  scannedCount?: number;
  universeSize?: number;
  partial?: boolean;
  elapsedMs?: number;
} {
  if (!raw || typeof raw !== 'object') return { matches: [] };
  const root = raw as Record<string, unknown>;
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(root.matches)
    ? root.matches
    : Array.isArray(root.results)
    ? root.results
    : Array.isArray(root.data)
    ? root.data
    : Array.isArray(root.items)
    ? root.items
    : [];

  const matches: ScannerMatchRow[] = [];
  for (const item of list) {
    if (typeof item === 'string') {
      matches.push({
        symbol: item.trim().toUpperCase(),
        ltp: 0,
        chgPct: 0,
        volume: 0,
        signal: 'Matched',
        pattern: '—',
        source: 'BACKEND',
      });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const symbol = String(
      obj.symbol ?? obj.tradingsymbol ?? obj.ticker ?? ''
    )
      .trim()
      .toUpperCase();
    if (!symbol) continue;

    const nameRaw = obj.name ?? obj.company_name;
    const name =
      typeof nameRaw === 'string' && nameRaw.trim() ? nameRaw.trim() : undefined;
    const segRaw = obj.segment;
    const segment =
      typeof segRaw === 'string' && segRaw.trim() ? segRaw.trim() : undefined;

    const ltp = Number(obj.ltp ?? obj.close ?? obj.last_price ?? obj.price ?? 0);
    const prevCloseNum = Number(obj.prev_close ?? obj.previous_close);
    const prevClose =
      Number.isFinite(prevCloseNum) && prevCloseNum > 0
        ? prevCloseNum
        : undefined;
    const chgPct = Number(
      obj.chg_pct ?? obj.change_pct ?? obj.chgPct ?? obj.pchange ?? 0
    );
    const volume = Number(obj.volume ?? obj.vol ?? obj.traded_volume ?? 0);
    const rangeTodayNum = Number(obj.range_today ?? obj.today_range);
    const rangeToday = Number.isFinite(rangeTodayNum) ? rangeTodayNum : undefined;
    const range1dNum = Number(obj.range_1d ?? obj.prev_range ?? obj.range_prev);
    const range1d = Number.isFinite(range1dNum) ? range1dNum : undefined;
    const pattern = String(obj.pattern ?? obj.candle_pattern ?? '—');
    const matchedRules = Array.isArray(obj.matched_rules)
      ? obj.matched_rules.join(', ')
      : '';
    const explicitSignal = obj.signal ?? obj.summary;

    const extraMetrics: Array<{ key: string; value: number | string }> = [];
    if (obj.metrics && typeof obj.metrics === 'object' && !Array.isArray(obj.metrics)) {
      for (const [k, v] of Object.entries(obj.metrics as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          extraMetrics.push({ key: k, value: v });
        } else if (typeof v === 'string' && v.trim()) {
          extraMetrics.push({ key: k, value: v.trim() });
        }
      }
    }
    for (const [k, v] of Object.entries(obj)) {
      if (STANDARD_MATCH_KEYS.has(k)) continue;
      if (typeof v === 'number' && Number.isFinite(v)) {
        extraMetrics.push({ key: k, value: v });
      } else if (typeof v === 'string' && v.trim()) {
        extraMetrics.push({ key: k, value: v.trim() });
      }
    }

    const metricsSummary =
      extraMetrics.length > 0
        ? extraMetrics
            .slice(0, 4)
            .map(({ key, value }) =>
              typeof value === 'number'
                ? `${formatMetricLabel(key)}: ${value.toFixed(2)}`
                : `${formatMetricLabel(key)}: ${value}`
            )
            .join(' · ')
        : undefined;

    const signal = String(
      explicitSignal ??
        (matchedRules || (pattern !== '—' ? pattern : segment ? `${segment} Match` : 'Rule Matched'))
    );

    matches.push({
      symbol,
      name,
      segment,
      ltp: Number.isFinite(ltp) ? ltp : 0,
      prevClose,
      chgPct: Number.isFinite(chgPct) ? chgPct : 0,
      volume: Number.isFinite(volume) ? volume : 0,
      rangeToday,
      range1d,
      signal,
      pattern: pattern || '—',
      metricsSummary,
      extraMetrics: extraMetrics.length > 0 ? extraMetrics : undefined,
      source: 'BACKEND',
    });
  }

  const backendSource =
    typeof root.source === 'string' && root.source.trim()
      ? root.source.trim()
      : undefined;
  const timeframesUsed = Array.isArray(root.timeframes_used)
    ? root.timeframes_used.map((tf) => String(tf))
    : undefined;
  const matchedCountNum = Number(root.matched_count);
  const scannedCount = Number(
    root.total_scanned ?? root.scanned_count ?? root.universe_count
  );
  const universeSizeNum = Number(root.universe_size);
  const elapsedMs = Number(root.elapsed_ms ?? root.duration_ms);

  return {
    matches,
    backendSource,
    timeframesUsed,
    matchedCount: Number.isFinite(matchedCountNum) ? matchedCountNum : undefined,
    scannedCount: Number.isFinite(scannedCount) ? scannedCount : undefined,
    universeSize: Number.isFinite(universeSizeNum) ? universeSizeNum : undefined,
    partial: typeof root.partial === 'boolean' ? root.partial : undefined,
    elapsedMs: Number.isFinite(elapsedMs) ? elapsedMs : undefined,
  };
}

async function probeBackendReachable(
  cleanBase: string,
  headers: Record<string, string>
): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${cleanBase}/health`, {
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function runLiveScanner(params: {
  segment: ScannerSegment;
  match_mode: ScannerMatchMode;
  limit: number;
  conditions: ScannerCondition[];
  instruments: FnoInstrument[];
  feedMode: FeedMode;
  feedConfig: FeedConfig;
}): Promise<ScannerRunResult> {
  const { segment, match_mode, limit, conditions, instruments, feedConfig } = params;
  const activeConditions = conditions.filter((c) => c.enabled);

  const targetInstruments = instruments.filter((inst) => {
    if (segment === 'FNO_INDICES') return inst.category === 'INDEX';
    if (segment === 'FNO_STOCKS') return inst.category === 'STOCK';
    return true;
  });

  if (activeConditions.length === 0) {
    return {
      matches: [],
      source: 'BACKEND',
      backendReachable: true,
      backendSource: 'Live Backend',
      scannedCount: targetInstruments.length,
    };
  }

  const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
  const headers = buildBackendHeaders(feedConfig.apiToken, {
    'Content-Type': 'application/json',
  });

  const payload = buildScannerRunPayload({
    segment,
    match_mode,
    limit,
    conditions: activeConditions,
  });

  // Live FastAPI endpoint: POST ${cleanBase}/api/scanner/run
  // 50000ms (50s) request timeout aligned with backend's 45s batched scan budget
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 50000);
  try {
    const res = await fetch(`${cleanBase}/api/scanner/run`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (res.ok) {
      const json = await res.json();
      const parsed = parseBackendRunResponse(json);
      const rawSource = parsed.backendSource || 'UPSTOX_LIVE_SCANNER';
      const displaySource =
        rawSource === 'FREE_PREVIEW'
          ? 'Free Preview Feed'
          : rawSource === 'UPSTOX_LIVE_SCANNER'
          ? 'Upstox Live Scanner'
          : rawSource;
      return {
        matches: parsed.matches.slice(0, payload.limit),
        source: 'BACKEND',
        backendReachable: true,
        backendSource: displaySource,
        timeframesUsed: parsed.timeframesUsed,
        matchedCount: parsed.matchedCount,
        scannedCount: parsed.scannedCount ?? targetInstruments.length,
        universeSize: parsed.universeSize,
        partial: parsed.partial,
        elapsedMs: parsed.elapsedMs,
        errorNote: undefined,
      };
    }

    // Backend responded with non-OK HTTP status: backend IS reachable, so never emit "Local Fallback"
    const errText = await res.text().catch(() => '');
    return {
      matches: [],
      source: 'BACKEND',
      backendReachable: true,
      backendSource: 'Live Backend',
      scannedCount: targetInstruments.length,
      errorNote: `Backend /api/scanner/run returned HTTP ${res.status}${
        errText ? `: ${errText.slice(0, 140)}` : ''
      } — click Run Scan to retry.`,
    };
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    const isReachable = await probeBackendReachable(cleanBase, headers);
    if (isReachable) {
      return {
        matches: [],
        source: 'BACKEND',
        backendReachable: true,
        backendSource: 'Live Backend',
        scannedCount: targetInstruments.length,
        errorNote: isTimeout
          ? 'Live backend scan timed out after 50s while fetching Upstox data — click Run Scan to retry.'
          : 'Live backend scan request was interrupted — click Run Scan to retry.',
      };
    }

    return {
      ...fallbackLocalEvaluation(
        targetInstruments,
        activeConditions,
        match_mode,
        payload.limit,
        `FastAPI backend (${cleanBase}) is offline — showing simulated scan preview.`
      ),
      backendReachable: false,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

function fallbackLocalEvaluation(
  targetInstruments: FnoInstrument[],
  activeConditions: ScannerCondition[],
  matchMode: ScannerMatchMode,
  limit: number,
  errorNote: string
): ScannerRunResult {
  const matches: ScannerMatchRow[] = [];

  for (let i = 0; i < targetInstruments.length; i++) {
    const inst = targetInstruments[i];
    let matched = false;

    if (matchMode === 'ALL') {
      matched = activeConditions.every((c) =>
        evaluateConditionOnBars(inst, i, c)
      );
    } else if (matchMode === 'ANY') {
      matched = activeConditions.some((c) =>
        evaluateConditionOnBars(inst, i, c)
      );
    } else {
      // CUSTOM: respect per-row logic_to_next with AND binding tighter than OR
      const groups: ScannerCondition[][] = [[]];
      for (let idx = 0; idx < activeConditions.length; idx++) {
        groups[groups.length - 1].push(activeConditions[idx]);
        if (
          idx < activeConditions.length - 1 &&
          activeConditions[idx].logic_to_next === 'OR'
        ) {
          groups.push([]);
        }
      }
      matched = groups.some((grp) =>
        grp.every((c) => evaluateConditionOnBars(inst, i, c))
      );
    }

    if (matched) {
      const bars = generateDeterministicBars(
        inst,
        activeConditions[0].left.timeframe,
        i
      );
      const last = bars[bars.length - 1];
      const prev = bars[bars.length - 2];
      const chgPct =
        inst.prevClose > 0
          ? ((inst.spot - inst.prevClose) / inst.prevClose) * 100
          : prev.close > 0
          ? ((last.close - prev.close) / prev.close) * 100
          : 0;

      matches.push({
        symbol: inst.symbol,
        name: inst.name,
        segment: inst.category,
        ltp: Number(inst.spot.toFixed(2)),
        prevClose: inst.prevClose > 0 ? Number(inst.prevClose.toFixed(2)) : undefined,
        chgPct: Number(chgPct.toFixed(2)),
        volume: Math.round(last.volume),
        rangeToday: Number((last.high - last.low).toFixed(2)),
        range1d: Number((prev.high - prev.low).toFixed(2)),
        signal: 'Rule Matched',
        pattern: '—',
        source: 'LOCAL',
      });
    }
  }

  return {
    matches: matches.slice(0, limit),
    source: 'LOCAL',
    scannedCount: targetInstruments.length,
    errorNote,
  };
}

export interface ScannerChartOpenContext {
  timeframe: CandleTimeframe;
  indicators: ScannerChartIndicatorSpec[];
}

export function extractChartContextFromConditions(
  conditions: ScannerCondition[]
): ScannerChartOpenContext {
  const active = conditions.filter((c) => c.enabled);
  const tfCounts = new Map<CandleTimeframe, number>();
  const indicatorSpecs: ScannerChartIndicatorSpec[] = [];
  const seenKeys = new Set<string>();

  const inspectOperand = (op: ScannerOperand) => {
    if (op.kind !== 'indicator') return;

    const tf = ALL_TIMEFRAMES.includes(op.timeframe as CandleTimeframe)
      ? (op.timeframe as CandleTimeframe)
      : '1D';
    tfCounts.set(tf, (tfCounts.get(tf) ?? 0) + 1);

    const metric = String(op.metric || '').trim().toLowerCase();
    const rawPeriod = Number(op.period);

    if (metric === 'sma') {
      const period = Number.isFinite(rawPeriod) && rawPeriod >= 1 ? Math.round(rawPeriod) : 20;
      const key = `SMA:${period}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        indicatorSpecs.push({ type: 'SMA', period, label: `SMA ${period}` });
      }
    } else if (metric === 'ema') {
      const period = Number.isFinite(rawPeriod) && rawPeriod >= 1 ? Math.round(rawPeriod) : 20;
      const key = `EMA:${period}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        indicatorSpecs.push({ type: 'EMA', period, label: `EMA ${period}` });
      }
    } else if (metric === 'rsi') {
      const period = Number.isFinite(rawPeriod) && rawPeriod >= 2 ? Math.round(rawPeriod) : 14;
      const key = `RSI:${period}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        indicatorSpecs.push({ type: 'RSI', period, label: `RSI (${period})` });
      }
    } else if (metric === 'vwap') {
      const key = 'VWAP:1';
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        indicatorSpecs.push({ type: 'VWAP', period: 1, label: 'VWAP' });
      }
    } else if (metric === 'bb_upper' || metric === 'bb_lower') {
      const period = Number.isFinite(rawPeriod) && rawPeriod >= 2 ? Math.round(rawPeriod) : 20;
      const key = `BB:${period}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        indicatorSpecs.push({ type: 'BB', period, label: `BB (${period})` });
      }
    }
  };

  for (const cond of active) {
    inspectOperand(cond.left);
    inspectOperand(cond.right);
  }

  let primaryTimeframe: CandleTimeframe = '1D';
  let bestCount = 0;
  for (const [tf, count] of tfCounts.entries()) {
    if (count > bestCount) {
      bestCount = count;
      primaryTimeframe = tf;
    }
  }

  return {
    timeframe: primaryTimeframe,
    indicators: indicatorSpecs,
  };
}

export type IndexAlignedSymbol = 'NIFTY' | 'BANKNIFTY' | 'SENSEX';
export type IndexAlignedTimeframe = '15m' | '1H';
export type IndexAlignedDirection = 'AUTO' | 'BULLISH' | 'BEARISH';
export type IndexAlignedTrend = 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
export type IndexAlignedEffectiveSide = 'BUY' | 'SELL' | 'NONE';

export interface IndexAlignedMatchRow {
  symbol: string;
  name?: string;
  side: 'BUY' | 'SELL';
  ltp: number;
  chgPct: number;
  volume: number;
  volRatio: number;
  rsi: number;
  ema20: number;
  vwap: number | null;
}

export interface IndexAlignedScannerResult {
  ok: boolean;
  backendReachable: boolean;
  source: 'UPSTOX_LIVE_SCANNER' | 'FREE_PREVIEW' | string;
  status: 'OK' | 'SIDEWAYS_SKIPPED' | string;
  message?: string;
  indexSymbol: IndexAlignedSymbol;
  indexTrend: IndexAlignedTrend;
  direction: IndexAlignedDirection;
  effectiveSide: IndexAlignedEffectiveSide;
  timeframe: IndexAlignedTimeframe;
  indexClose: number | null;
  indexEma20: number | null;
  indexVwap: number | null;
  totalScanned: number;
  universeSize: number;
  matchedCount: number;
  partial: boolean;
  elapsedMs?: number;
  matches: IndexAlignedMatchRow[];
  errorNote?: string;
}

function toFiniteNumberOrNull(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toFiniteNumber(v: unknown, fallback = 0): number {
  const n = toFiniteNumberOrNull(v);
  return n !== null ? n : fallback;
}

export async function runIndexAlignedScanner(params: {
  indexSymbol: IndexAlignedSymbol;
  timeframe: IndexAlignedTimeframe;
  direction: IndexAlignedDirection;
  limit?: number;
  feedConfig: FeedConfig;
}): Promise<IndexAlignedScannerResult> {
  const {
    indexSymbol,
    timeframe,
    direction,
    limit = 30,
    feedConfig,
  } = params;

  const cleanBase = normalizeRestBaseUrl(feedConfig.restUrl);
  if (!cleanBase) {
    return {
      ok: false,
      backendReachable: false,
      source: 'OFFLINE',
      status: 'ERROR',
      indexSymbol,
      indexTrend: 'SIDEWAYS',
      direction,
      effectiveSide: 'NONE',
      timeframe,
      indexClose: null,
      indexEma20: null,
      indexVwap: null,
      totalScanned: 0,
      universeSize: 0,
      matchedCount: 0,
      partial: false,
      matches: [],
      errorNote:
        'Backend REST API URL is not configured. Configure it in Feed & WebSocket Settings (or set VITE_API_URL) to run the live Index-Aligned Scanner.',
    };
  }

  const headers = buildBackendHeaders(feedConfig.apiToken, {
    'Content-Type': 'application/json',
  });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 50000);

  try {
    const res = await fetch(`${cleanBase}/api/scanner/index-aligned`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        index_symbol: indexSymbol,
        timeframe,
        direction,
        limit: Math.min(100, Math.max(1, Math.round(limit))),
      }),
      signal: controller.signal,
    });

    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      const rawTrend = String(json.index_trend || 'SIDEWAYS').toUpperCase();
      const indexTrend: IndexAlignedTrend =
        rawTrend === 'BULLISH' || rawTrend === 'BEARISH'
          ? rawTrend
          : 'SIDEWAYS';

      const rawSide = String(json.effective_side || 'NONE').toUpperCase();
      const effectiveSide: IndexAlignedEffectiveSide =
        rawSide === 'BUY' || rawSide === 'SELL' ? rawSide : 'NONE';

      const rawDir = String(json.direction || direction).toUpperCase();
      const parsedDirection: IndexAlignedDirection =
        rawDir === 'BULLISH' || rawDir === 'BEARISH' ? rawDir : 'AUTO';

      const rawIdx = String(json.index_symbol || indexSymbol).toUpperCase();
      const parsedIdx: IndexAlignedSymbol =
        rawIdx === 'BANKNIFTY' || rawIdx === 'SENSEX' ? rawIdx : 'NIFTY';

      const rawTf = String(json.timeframe || timeframe);
      const parsedTf: IndexAlignedTimeframe = rawTf === '1H' ? '1H' : '15m';

      const rawMatches = Array.isArray(json.matches) ? json.matches : [];
      const matches: IndexAlignedMatchRow[] = [];
      for (const item of rawMatches) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const sym = String(r.symbol || '').trim().toUpperCase();
        if (!sym) continue;
        const sideRaw = String(r.side || effectiveSide || 'BUY').toUpperCase();
        const rawRowVwap = toFiniteNumberOrNull(r.vwap);
        matches.push({
          symbol: sym,
          name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : undefined,
          side: sideRaw === 'SELL' ? 'SELL' : 'BUY',
          ltp: toFiniteNumber(r.ltp, 0),
          chgPct: toFiniteNumber(r.chg_pct, 0),
          volume: Math.max(0, Math.round(toFiniteNumber(r.volume, 0))),
          volRatio: toFiniteNumber(r.vol_ratio, 0),
          rsi: toFiniteNumber(r.rsi, 0),
          ema20: toFiniteNumber(r.ema20, 0),
          vwap: rawRowVwap !== null && rawRowVwap > 0 ? rawRowVwap : null,
        });
      }

      const rawIndexVwap = toFiniteNumberOrNull(json.index_vwap);
      const safeIndexVwap =
        rawIndexVwap !== null && rawIndexVwap > 0 ? rawIndexVwap : null;

      return {
        ok: true,
        backendReachable: true,
        source: String(json.source || 'UPSTOX_LIVE_SCANNER'),
        status: String(json.status || 'OK'),
        message: typeof json.message === 'string' ? json.message : undefined,
        indexSymbol: parsedIdx,
        indexTrend,
        direction: parsedDirection,
        effectiveSide,
        timeframe: parsedTf,
        indexClose: toFiniteNumberOrNull(json.index_close),
        indexEma20: toFiniteNumberOrNull(json.index_ema20),
        indexVwap: safeIndexVwap,
        totalScanned: Math.max(0, Math.round(toFiniteNumber(json.total_scanned, 0))),
        universeSize: Math.max(0, Math.round(toFiniteNumber(json.universe_size, 0))),
        matchedCount: Math.max(
          matches.length,
          Math.round(toFiniteNumber(json.matched_count, matches.length))
        ),
        partial: Boolean(json.partial),
        elapsedMs: toFiniteNumberOrNull(json.elapsed_ms) ?? undefined,
        matches,
      };
    }

    let detail = '';
    try {
      const errJson = (await res.json()) as Record<string, unknown>;
      detail = String(errJson.detail || errJson.error || errJson.message || '').trim();
    } catch {
      detail = (await res.text().catch(() => '')).trim();
    }
    return {
      ok: false,
      backendReachable: true,
      source: 'BACKEND',
      status: 'ERROR',
      indexSymbol,
      indexTrend: 'SIDEWAYS',
      direction,
      effectiveSide: 'NONE',
      timeframe,
      indexClose: null,
      indexEma20: null,
      indexVwap: null,
      totalScanned: 0,
      universeSize: 0,
      matchedCount: 0,
      partial: false,
      matches: [],
      errorNote: `Backend /api/scanner/index-aligned returned HTTP ${res.status}${
        detail ? `: ${detail.slice(0, 160)}` : ''
      }.`,
    };
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'AbortError';
    const isReachable = await probeBackendReachable(cleanBase, headers);
    return {
      ok: false,
      backendReachable: isReachable,
      source: isReachable ? 'BACKEND' : 'OFFLINE',
      status: 'ERROR',
      indexSymbol,
      indexTrend: 'SIDEWAYS',
      direction,
      effectiveSide: 'NONE',
      timeframe,
      indexClose: null,
      indexEma20: null,
      indexVwap: null,
      totalScanned: 0,
      universeSize: 0,
      matchedCount: 0,
      partial: false,
      matches: [],
      errorNote: isReachable
        ? isTimeout
          ? 'Index-Aligned scanner timed out after 50s while fetching Upstox data — click Run Readymade Scan to retry.'
          : 'Index-Aligned scanner request was interrupted — click Run Readymade Scan to retry.'
        : `FastAPI backend (${cleanBase}) is unreachable. Ensure the backend server is running and try again.`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}


