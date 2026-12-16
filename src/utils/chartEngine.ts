import {
  BusinessDay,
  TickMarkType,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';
import {
  BUILTIN_FNO_INSTRUMENTS,
  FnoInstrument,
  getBuiltinInstrument,
} from '../data/fnoInstruments';
import {
  ExpiryOption,
  OptionChainRow,
} from '../types/options';
import {
  buildDefaultExpiries,
  generateInitialOptionChain,
} from '../data/mockNiftyChain';
import { normalizeExpiryToIso, parseBackendExpiries, parseIncomingFeedPayload } from './feedParser';
import { buildBackendHeaders, normalizeRestBaseUrl } from './backendConfig';

export type CandleInstrumentMode = 'SPOT' | 'FUT' | 'CE' | 'PE';

export type CandleTimeframe =
  | '1m'
  | '3m'
  | '5m'
  | '15m'
  | '30m'
  | '1H'
  | '2H'
  | '4H'
  | '1D'
  | '1W'
  | '1M';

export type ChartLayoutMode = '1' | '2' | '3' | '4';
export type ChartThemeMode = 'light' | 'dark';

export type IndicatorType = 'EMA' | 'SMA' | 'VWAP' | 'BB' | 'RSI' | 'VOLUME';
export type PriceSource = 'close' | 'hlc3' | 'ohlc4' | 'open' | 'high' | 'low';

export interface ScannerChartIndicatorSpec {
  type: IndicatorType;
  period: number;
  label?: string;
}

export interface ChartIndicatorConfig {
  id: string;
  type: IndicatorType;
  period: number;
  stdDev?: number;
  source: PriceSource;
  color: string;
  lineWidth: 1 | 2 | 3 | 4;
  visible: boolean;
  fromScanner?: boolean;
}

export interface ChartSelectionTarget {
  mode: 'SPOT' | 'FUT' | 'OPTION';
  strike?: number;
  optionType?: 'CE' | 'PE';
  timeframe?: CandleTimeframe;
  scannerIndicators?: ScannerChartIndicatorSpec[];
  nonce: number;
}

export interface CandleBar {
  timeSec: number;
  timeKey: string;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TimeframeGroup {
  label: string;
  items: { tf: CandleTimeframe; title: string }[];
}

export const TIMEFRAME_GROUPS: TimeframeGroup[] = [
  {
    label: 'Minutes',
    items: [
      { tf: '1m', title: '1 Minute' },
      { tf: '3m', title: '3 Minutes' },
      { tf: '5m', title: '5 Minutes' },
      { tf: '15m', title: '15 Minutes' },
      { tf: '30m', title: '30 Minutes' },
    ],
  },
  {
    label: 'Hours',
    items: [
      { tf: '1H', title: '1 Hour' },
      { tf: '2H', title: '2 Hours' },
      { tf: '4H', title: '4 Hours' },
    ],
  },
  {
    label: 'Days / Weeks / Months',
    items: [
      { tf: '1D', title: '1 Day' },
      { tf: '1W', title: '1 Week' },
      { tf: '1M', title: '1 Month' },
    ],
  },
];

export const ALL_TIMEFRAMES: CandleTimeframe[] = [
  '1m',
  '3m',
  '5m',
  '15m',
  '30m',
  '1H',
  '2H',
  '4H',
  '1D',
  '1W',
  '1M',
];

export const TF_SECONDS: Record<CandleTimeframe, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1H': 3600,
  '2H': 7200,
  '4H': 14400,
  '1D': 86400,
  '1W': 604800,
  '1M': 2592000,
};

export function isDateScaleTimeframe(tf: CandleTimeframe): boolean {
  return tf === '1D' || tf === '1W' || tf === '1M';
}

export const PINNED_TIMEFRAMES_STORAGE_KEY = 'option_chalisa_pinned_timeframes_v1';
export const CHART_TIMEFRAME_STORAGE_KEY = 'option_chalisa_chart_timeframe_v1';

export const QUICK_TIMEFRAMES: CandleTimeframe[] = [
  '1m',
  '5m',
  '15m',
  '1H',
  '1D',
  '1W',
  '1M',
];

export const DEFAULT_PINNED_TIMEFRAMES: CandleTimeframe[] = [
  '1m',
  '5m',
  '15m',
  '1H',
  '1D',
];

export function loadSavedChartTimeframe(): CandleTimeframe {
  try {
    const raw = window.localStorage.getItem(CHART_TIMEFRAME_STORAGE_KEY);
    if (raw && ALL_TIMEFRAMES.includes(raw as CandleTimeframe)) {
      return raw as CandleTimeframe;
    }
  } catch {
    // ignore storage failures
  }
  return '15m';
}

export function persistChartTimeframe(tf: CandleTimeframe): void {
  try {
    window.localStorage.setItem(CHART_TIMEFRAME_STORAGE_KEY, tf);
  } catch {
    // ignore storage failures
  }
}

export function loadPinnedTimeframes(): CandleTimeframe[] {
  try {
    const raw = window.localStorage.getItem(PINNED_TIMEFRAMES_STORAGE_KEY);
    if (!raw) return DEFAULT_PINNED_TIMEFRAMES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_PINNED_TIMEFRAMES;
    const valid = parsed.filter((t): t is CandleTimeframe =>
      ALL_TIMEFRAMES.includes(t as CandleTimeframe)
    );
    return valid.length > 0 ? valid : DEFAULT_PINNED_TIMEFRAMES;
  } catch {
    return DEFAULT_PINNED_TIMEFRAMES;
  }
}

export function persistPinnedTimeframes(items: CandleTimeframe[]): void {
  try {
    window.localStorage.setItem(PINNED_TIMEFRAMES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage failures
  }
}

export const DEFAULT_PANE_INDICATORS: ChartIndicatorConfig[] = [
  {
    id: 'ind-ema-5',
    type: 'EMA',
    period: 5,
    source: 'close',
    color: '#F59E0B',
    lineWidth: 1,
    visible: false,
  },
  {
    id: 'ind-ema-20',
    type: 'EMA',
    period: 20,
    source: 'close',
    color: '#2563EB',
    lineWidth: 2,
    visible: false,
  },
  {
    id: 'ind-ema-200',
    type: 'EMA',
    period: 200,
    source: 'close',
    color: '#9333EA',
    lineWidth: 2,
    visible: false,
  },
  {
    id: 'ind-vol',
    type: 'VOLUME',
    period: 1,
    source: 'close',
    color: '#089981',
    lineWidth: 1,
    visible: true,
  },
];

export function formatIndicatorLabel(ind: ChartIndicatorConfig): string {
  switch (ind.type) {
    case 'EMA':
      return `EMA ${ind.period}`;
    case 'SMA':
      return `SMA ${ind.period}`;
    case 'VWAP':
      return 'VWAP';
    case 'BB':
      return `BB (${ind.period}, ${ind.stdDev ?? 2})`;
    case 'RSI':
      return `RSI (${ind.period})`;
    case 'VOLUME':
      return 'Vol';
  }
}

const SCANNER_INDICATOR_PALETTE = [
  '#EA580C',
  '#0284C7',
  '#16A34A',
  '#9333EA',
  '#DC2626',
  '#0D9488',
];

export function mergeScannerIndicatorsIntoPane(
  currentIndicators: ChartIndicatorConfig[],
  specs: ScannerChartIndicatorSpec[]
): { indicators: ChartIndicatorConfig[]; scannerLinkedIds: string[] } {
  // Keep user's manual & default indicators while stripping previously auto-added scanner overlays
  const base = currentIndicators
    .filter((ind) => !ind.id.startsWith('scanner-'))
    .map((ind) => ({ ...ind }));

  const scannerLinkedIds: string[] = [];
  let paletteIdx = 0;

  for (const spec of specs) {
    const existing = base.find(
      (ind) =>
        ind.type === spec.type &&
        (spec.type === 'VWAP' ||
          spec.type === 'VOLUME' ||
          ind.period === spec.period)
    );

    if (existing) {
      existing.visible = true;
      existing.fromScanner = true;
      if (!scannerLinkedIds.includes(existing.id)) {
        scannerLinkedIds.push(existing.id);
      }
    } else {
      const id = `scanner-${spec.type.toLowerCase()}-${spec.period}`;
      const color =
        spec.type === 'VWAP'
          ? '#D97706'
          : spec.type === 'RSI'
          ? '#7C3AED'
          : SCANNER_INDICATOR_PALETTE[
              paletteIdx++ % SCANNER_INDICATOR_PALETTE.length
            ];
      base.push({
        id,
        type: spec.type,
        period: spec.period,
        stdDev: spec.type === 'BB' ? 2 : undefined,
        source: 'close',
        color,
        lineWidth: 2,
        visible: true,
        fromScanner: true,
      });
      if (!scannerLinkedIds.includes(id)) {
        scannerLinkedIds.push(id);
      }
    }
  }

  return { indicators: base, scannerLinkedIds };
}

export const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const IST_TIME_ZONE = 'Asia/Kolkata';

export function formatIstDateStr(ms: number): string {
  return new Date(ms).toLocaleDateString('en-CA', {
    timeZone: IST_TIME_ZONE,
  });
}

export function dateStrToIstSec(dateStr: string): number {
  const parsed = Date.parse(`${dateStr}T00:00:00+05:30`);
  return Number.isNaN(parsed)
    ? Math.floor(Date.now() / 1000)
    : Math.floor(parsed / 1000);
}

export const dateStrToUtcSec = dateStrToIstSec;

export function getIstMarketBucketSec(
  epochSec: number,
  tf: CandleTimeframe
): number {
  const istDayStr = formatIstDateStr(epochSec * 1000);
  const istDayStartSec = dateStrToIstSec(istDayStr);
  if (isDateScaleTimeframe(tf)) {
    return istDayStartSec;
  }
  const stepSec = TF_SECONDS[tf];
  const marketOpenSec = istDayStartSec + 9 * 3600 + 15 * 60;
  return (
    marketOpenSec + Math.floor((epochSec - marketOpenSec) / stepSec) * stepSec
  );
}

function formatIstParts(
  ms: number,
  options: Intl.DateTimeFormatOptions
): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIME_ZONE,
    ...options,
  }).formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }
  return map;
}

export function formatIstLabel(timeSec: number, tf: CandleTimeframe): string {
  const ms = timeSec * 1000;
  if (isDateScaleTimeframe(tf)) {
    const p = formatIstParts(ms, {
      day: '2-digit',
      month: 'short',
      year: tf === '1M' ? '2-digit' : undefined,
    });
    return tf === '1M' && p.year
      ? `${p.day} ${p.month} '${p.year}`
      : `${p.day} ${p.month}`;
  }
  const p = formatIstParts(ms, {
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${p.hour}:${p.minute}`;
}

function isBusinessDayObj(t: unknown): t is BusinessDay {
  return (
    Boolean(t) &&
    typeof t === 'object' &&
    'year' in (t as Record<string, unknown>) &&
    'month' in (t as Record<string, unknown>) &&
    'day' in (t as Record<string, unknown>)
  );
}

function businessDayToStr(bd: BusinessDay): string {
  const y = String(bd.year).padStart(4, '0');
  const m = String(bd.month).padStart(2, '0');
  const d = String(bd.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function chartTimeToKey(t: Time): string {
  if (typeof t === 'number' && Number.isFinite(t)) {
    return String(Math.floor(t));
  }
  if (typeof t === 'string') {
    return t;
  }
  if (isBusinessDayObj(t)) {
    return businessDayToStr(t);
  }
  return '';
}

export function formatChartTimeForAxis(
  t: Time,
  tf: CandleTimeframe,
  tickMarkType?: TickMarkType
): string {
  try {
    let ms: number | null = null;
    if (typeof t === 'number' && Number.isFinite(t)) {
      ms = t * 1000;
    } else {
      const dateStr =
        typeof t === 'string'
          ? t
          : isBusinessDayObj(t)
          ? businessDayToStr(t)
          : null;
      if (dateStr && VALID_DATE_RE.test(dateStr)) {
        const parsed = Date.parse(`${dateStr}T00:00:00+05:30`);
        if (!Number.isNaN(parsed)) ms = parsed;
      }
    }

    if (ms === null) return String(t);

    if (tickMarkType === TickMarkType.Year) {
      return new Date(ms).toLocaleDateString('en-IN', {
        timeZone: IST_TIME_ZONE,
        year: 'numeric',
      });
    }

    if (tickMarkType === TickMarkType.Month) {
      const p = formatIstParts(ms, { month: 'short', year: '2-digit' });
      return `${p.month} '${p.year}`;
    }

    if (isDateScaleTimeframe(tf) || tickMarkType === TickMarkType.DayOfMonth) {
      const p = formatIstParts(ms, {
        day: '2-digit',
        month: 'short',
        year: tf === '1M' ? '2-digit' : undefined,
      });
      return tf === '1M' && p.year
        ? `${p.day} ${p.month} '${p.year}`
        : `${p.day} ${p.month}`;
    }

    if (tickMarkType === TickMarkType.TimeWithSeconds) {
      const p = formatIstParts(ms, {
        hourCycle: 'h23',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      return `${p.hour}:${p.minute}:${p.second}`;
    }

    return formatIstLabel(ms / 1000, tf);
  } catch {
    return String(t);
  }
}

export function formatChartTimeForTooltip(
  t: Time,
  tf?: CandleTimeframe
): string {
  try {
    if (typeof t === 'number' && Number.isFinite(t)) {
      const ms = t * 1000;
      if (tf && isDateScaleTimeframe(tf)) {
        const p = formatIstParts(ms, {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        return `${p.day} ${p.month} ${p.year} IST`;
      }
      const p = formatIstParts(ms, {
        day: '2-digit',
        month: 'short',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      });
      return `${p.day} ${p.month} '${p.year}, ${p.hour}:${p.minute} IST`;
    }
    const dateStr =
      typeof t === 'string' ? t : isBusinessDayObj(t) ? businessDayToStr(t) : '';
    if (VALID_DATE_RE.test(dateStr)) {
      const ms = Date.parse(`${dateStr}T00:00:00+05:30`);
      if (!Number.isNaN(ms)) {
        const p = formatIstParts(ms, {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        return `${p.day} ${p.month} ${p.year} IST`;
      }
    }
    return dateStr;
  } catch {
    return String(t);
  }
}

export function formatCandleTimestampIst(
  bar: CandleBar,
  tf: CandleTimeframe
): string {
  return formatChartTimeForTooltip(getBarChartTime(bar, tf), tf);
}

export function parseTimeToSec(rawTime: unknown, fallbackSec: number): number {
  if (typeof rawTime === 'number' && Number.isFinite(rawTime)) {
    return Math.floor(rawTime < 1e12 ? rawTime : rawTime / 1000);
  }
  if (typeof rawTime === 'string' && rawTime.trim()) {
    const trimmed = rawTime.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return Math.floor(numeric < 1e12 ? numeric : numeric / 1000);
    }
    if (VALID_DATE_RE.test(trimmed)) {
      return dateStrToUtcSec(trimmed);
    }
    const naiveDt = trimmed.match(
      /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?$/
    );
    if (naiveDt) {
      const parsedIst = Date.parse(
        `${naiveDt[1]}T${naiveDt[2]}:${naiveDt[3] ?? '00'}+05:30`
      );
      if (!Number.isNaN(parsedIst)) return Math.floor(parsedIst / 1000);
    }
    const hhmm = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (hhmm) {
      const istDate = formatIstDateStr(Date.now());
      const h = hhmm[1].padStart(2, '0');
      const m = hhmm[2].padStart(2, '0');
      const s = (hhmm[3] ?? '00').padStart(2, '0');
      const parsed = Date.parse(`${istDate}T${h}:${m}:${s}+05:30`);
      if (!Number.isNaN(parsed)) return Math.floor(parsed / 1000);
    }
    const parsedMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedMs)) return Math.floor(parsedMs / 1000);
  }
  return fallbackSec;
}

export function sanitizeAndSortCandles(
  bars: CandleBar[],
  tf: CandleTimeframe
): CandleBar[] {
  const byKey = new Map<string, CandleBar>();
  const dateMode = isDateScaleTimeframe(tf);

  for (const bar of bars) {
    if (
      !Number.isFinite(bar.open) ||
      !Number.isFinite(bar.high) ||
      !Number.isFinite(bar.low) ||
      !Number.isFinite(bar.close) ||
      !Number.isFinite(bar.timeSec) ||
      bar.open <= 0 ||
      bar.high <= 0 ||
      bar.low <= 0 ||
      bar.close <= 0
    ) {
      continue;
    }

    const open = Number(bar.open.toFixed(2));
    const close = Number(bar.close.toFixed(2));
    const high = Number(Math.max(bar.high, open, close).toFixed(2));
    const low = Number(Math.min(bar.low, open, close).toFixed(2));
    const volume = Number.isFinite(bar.volume)
      ? Math.max(0, Math.round(bar.volume))
      : 0;

    if (dateMode) {
      const dateStr = VALID_DATE_RE.test(bar.timeKey)
        ? bar.timeKey
        : formatIstDateStr(bar.timeSec * 1000);
      if (!VALID_DATE_RE.test(dateStr)) continue;
      const utcSec = dateStrToUtcSec(dateStr);
      byKey.set(dateStr, {
        timeSec: utcSec,
        timeKey: dateStr,
        timeLabel: formatIstLabel(utcSec, tf),
        open,
        high,
        low,
        close,
        volume,
      });
    } else {
      const sec = Math.floor(bar.timeSec);
      const key = String(sec);
      byKey.set(key, {
        timeSec: sec,
        timeKey: key,
        timeLabel: formatIstLabel(sec, tf),
        open,
        high,
        low,
        close,
        volume,
      });
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => a.timeSec - b.timeSec)
    .slice(-600);
}

export function parseBackendCandlesResponse(
  raw: unknown,
  tf: CandleTimeframe
): { bars: CandleBar[]; hasArray: boolean } {
  if (!raw || typeof raw !== 'object') return { bars: [], hasArray: false };
  const root = raw as Record<string, unknown>;
  const dataObj =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null;

  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(root.candles)
    ? root.candles
    : Array.isArray(root.bars)
    ? root.bars
    : Array.isArray(root.ohlc)
    ? root.ohlc
    : Array.isArray(root.data)
    ? root.data
    : dataObj && Array.isArray(dataObj.candles)
    ? dataObj.candles
    : dataObj && Array.isArray(dataObj.bars)
    ? dataObj.bars
    : dataObj && Array.isArray(dataObj.ohlc)
    ? dataObj.ohlc
    : null;

  if (!list) {
    return { bars: [], hasArray: false };
  }

  const stepSec = TF_SECONDS[tf];
  const baseSec = Math.floor(Date.now() / 1000) - list.length * stepSec;
  const parsed: CandleBar[] = [];
  const dateMode = isDateScaleTimeframe(tf);

  for (let idx = 0; idx < list.length; idx++) {
    const item = list[idx];
    const fallbackSec = baseSec + idx * stepSec;

    if (Array.isArray(item) && item.length >= 5) {
      const open = Number(item[1]);
      const high = Number(item[2]);
      const low = Number(item[3]);
      const close = Number(item[4]);
      const volume = Number(item[5] ?? 0);
      if ([open, high, low, close].every(Number.isFinite)) {
        const rawTime = item[0];
        const rawStr = typeof rawTime === 'string' ? rawTime.trim() : '';
        const timeSec = parseTimeToSec(rawTime, fallbackSec);
        const timeKey = dateMode
          ? VALID_DATE_RE.test(rawStr)
            ? rawStr
            : formatIstDateStr(timeSec * 1000)
          : String(timeSec);
        parsed.push({
          timeSec,
          timeKey,
          timeLabel: '',
          open,
          high,
          low,
          close,
          volume: Number.isFinite(volume) ? Math.max(0, volume) : 0,
        });
      }
      continue;
    }

    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const open = Number(obj.open ?? obj.o);
      const high = Number(obj.high ?? obj.h);
      const low = Number(obj.low ?? obj.l);
      const close = Number(obj.close ?? obj.c);
      const volume = Number(obj.volume ?? obj.v ?? 0);
      const rawTime =
        obj.time ?? obj.timestamp ?? obj.t ?? obj.datetime ?? obj.date ?? obj.ts;
      if ([open, high, low, close].every(Number.isFinite)) {
        const rawStr = typeof rawTime === 'string' ? rawTime.trim() : '';
        const timeSec = parseTimeToSec(rawTime, fallbackSec);
        const timeKey = dateMode
          ? VALID_DATE_RE.test(rawStr)
            ? rawStr
            : formatIstDateStr(timeSec * 1000)
          : String(timeSec);
        parsed.push({
          timeSec,
          timeKey,
          timeLabel: '',
          open,
          high,
          low,
          close,
          volume: Number.isFinite(volume) ? Math.max(0, volume) : 0,
        });
      }
    }
  }

  return { bars: sanitizeAndSortCandles(parsed, tf), hasArray: true };
}

function generateDateKeys(count: number, tf: CandleTimeframe): string[] {
  const todayStr = formatIstDateStr(Date.now());
  const cursor = new Date(`${todayStr}T00:00:00Z`);
  const dates: string[] = [];

  if (tf === '1M') {
    for (let i = 0; i < count; i++) {
      const d = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - i, 1));
      dates.push(d.toISOString().slice(0, 10));
    }
    return dates.reverse();
  }

  if (tf === '1W') {
    const day = cursor.getUTCDay();
    const diffToMon = (day + 6) % 7;
    cursor.setUTCDate(cursor.getUTCDate() - diffToMon);
    for (let i = 0; i < count; i++) {
      const d = new Date(cursor.getTime());
      d.setUTCDate(d.getUTCDate() - i * 7);
      dates.push(d.toISOString().slice(0, 10));
    }
    return dates.reverse();
  }

  dates.push(todayStr);
  while (dates.length < count) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
  }
  return dates.reverse();
}

export function generateFallbackCandles(
  endPriceRaw: number,
  seedKey: string,
  tf: CandleTimeframe,
  isOption: boolean
): CandleBar[] {
  const endPrice =
    Number.isFinite(endPriceRaw) && endPriceRaw > 0
      ? endPriceRaw
      : isOption
      ? 100
      : 25000;
  const count = tf === '1M' ? 120 : tf === '1W' ? 180 : tf === '1D' ? 300 : 240;

  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) % 100000;
  }

  const tfStepSec = TF_SECONDS[tf];
  const volFactor =
    tf === '1m'
      ? 0.0014
      : tf === '3m'
      ? 0.0021
      : tf === '5m'
      ? 0.0026
      : tf === '15m'
      ? 0.0042
      : tf === '30m'
      ? 0.0056
      : tf === '1H'
      ? 0.0075
      : tf === '2H'
      ? 0.0095
      : tf === '4H'
      ? 0.011
      : tf === '1D'
      ? 0.0125
      : tf === '1W'
      ? 0.024
      : 0.042;
  const barVolatility = endPrice * volFactor * (isOption ? 3.2 : 1);

  const closes: number[] = new Array(count);
  closes[count - 1] = endPrice;
  for (let i = count - 2; i >= 0; i--) {
    const r = seededRand(hash + i * 7 + tfStepSec) - 0.49;
    const step = r * barVolatility;
    closes[i] = Math.max(isOption ? 0.5 : 10, closes[i + 1] - step);
  }

  const dateMode = isDateScaleTimeframe(tf);
  const dateKeys = dateMode ? generateDateKeys(count, tf) : null;
  const nowBucketSec = getIstMarketBucketSec(Math.floor(Date.now() / 1000), tf);
  const bars: CandleBar[] = [];

  for (let i = 0; i < count; i++) {
    const open =
      i === 0
        ? closes[0] * (1 + (seededRand(hash + 3) - 0.5) * 0.003)
        : closes[i - 1];
    const close = closes[i];
    const wickUp = Math.abs(seededRand(hash + i * 13)) * barVolatility * 0.75;
    const wickDown = Math.abs(seededRand(hash + i * 19)) * barVolatility * 0.75;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(isOption ? 0.05 : 10, Math.min(open, close) - wickDown);

    const bodyRatio = Math.abs(close - open) / Math.max(barVolatility, 0.01);
    const baseVolume = isOption ? 18500 : 140000;
    const volume = Math.round(
      baseVolume * (0.55 + seededRand(hash + i * 29) * 1.1 + bodyRatio * 0.65)
    );

    if (dateMode && dateKeys) {
      const dateStr = dateKeys[i];
      const utcSec = dateStrToUtcSec(dateStr);
      bars.push({
        timeSec: utcSec,
        timeKey: dateStr,
        timeLabel: formatIstLabel(utcSec, tf),
        open,
        high,
        low,
        close,
        volume,
      });
    } else {
      const timeSec = nowBucketSec - (count - 1 - i) * tfStepSec;
      bars.push({
        timeSec,
        timeKey: String(timeSec),
        timeLabel: formatIstLabel(timeSec, tf),
        open,
        high,
        low,
        close,
        volume,
      });
    }
  }

  return sanitizeAndSortCandles(bars, tf);
}

export function extractSourceValues(
  bars: CandleBar[],
  source: PriceSource
): number[] {
  return bars.map((b) => {
    switch (source) {
      case 'open':
        return b.open;
      case 'high':
        return b.high;
      case 'low':
        return b.low;
      case 'hlc3':
        return (b.high + b.low + b.close) / 3;
      case 'ohlc4':
        return (b.open + b.high + b.low + b.close) / 4;
      case 'close':
      default:
        return b.close;
    }
  });
}

export function computeEMAFromValues(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const p = Math.max(1, Math.round(period));
  const k = 2 / (p + 1);
  const ema: number[] = [Number(values[0].toFixed(2))];
  for (let i = 1; i < values.length; i++) {
    const val = values[i] * k + ema[i - 1] * (1 - k);
    ema.push(Number(val.toFixed(2)));
  }
  return ema;
}

export function computeSMAFromValues(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const p = Math.max(1, Math.round(period));
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= p) {
      sum -= values[i - p];
    }
    const denom = Math.min(i + 1, p);
    out.push(Number((sum / denom).toFixed(2)));
  }
  return out;
}

export function computeVWAPValues(bars: CandleBar[]): number[] {
  const out: number[] = [];
  let cumPV = 0;
  let cumVol = 0;
  for (const b of bars) {
    const typical = (b.high + b.low + b.close) / 3;
    const vol = Math.max(b.volume, 1);
    cumPV += typical * vol;
    cumVol += vol;
    out.push(Number((cumPV / cumVol).toFixed(2)));
  }
  return out;
}

export function computeBollingerBands(
  bars: CandleBar[],
  period = 20,
  stdDevMult = 2,
  source: PriceSource = 'close'
): { upper: number[]; middle: number[]; lower: number[] } {
  const vals = extractSourceValues(bars, source);
  const p = Math.max(2, Math.round(period));
  const mult = Math.max(0.5, stdDevMult);
  const upper: number[] = [];
  const middle: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < vals.length; i++) {
    const start = Math.max(0, i - p + 1);
    const slice = vals.slice(start, i + 1);
    const mean = slice.reduce((acc, v) => acc + v, 0) / slice.length;
    const variance =
      slice.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / slice.length;
    const sd = Math.sqrt(variance);
    middle.push(Number(mean.toFixed(2)));
    upper.push(Number((mean + mult * sd).toFixed(2)));
    lower.push(Number((mean - mult * sd).toFixed(2)));
  }
  return { upper, middle, lower };
}

export function computeRSIValues(
  bars: CandleBar[],
  period = 14,
  source: PriceSource = 'close'
): number[] {
  const vals = extractSourceValues(bars, source);
  if (vals.length === 0) return [];
  const p = Math.max(2, Math.round(period));
  const out: number[] = [50];
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < vals.length; i++) {
    const diff = vals[i] - vals[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    if (i <= p) {
      avgGain += gain / p;
      avgLoss += loss / p;
    } else {
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
    }

    if (avgLoss === 0) {
      out.push(avgGain === 0 ? 50 : 100);
    } else {
      const rs = avgGain / avgLoss;
      out.push(Number((100 - 100 / (1 + rs)).toFixed(2)));
    }
  }
  return out;
}

export function getBarChartTime(bar: CandleBar, tf: CandleTimeframe): Time {
  return isDateScaleTimeframe(tf) ? bar.timeKey : (bar.timeSec as UTCTimestamp);
}

export interface PaneSymbolMarketSnapshot {
  symbol: string;
  spot: number;
  prevClose: number;
  futPrice: number;
  expiries: ExpiryOption[];
  selectedExpiryId: string;
  chain: OptionChainRow[];
}

export function buildFallbackSymbolSnapshot(
  sym: string,
  instruments: FnoInstrument[] = BUILTIN_FNO_INSTRUMENTS
): PaneSymbolMarketSnapshot {
  const inst =
    instruments.find((i) => i.symbol.toUpperCase() === sym.toUpperCase()) ||
    getBuiltinInstrument(sym);
  const spot = inst?.spot ?? 25000;
  const prevClose = inst?.prevClose ?? Number((spot * 0.996).toFixed(2));
  const futPrice = inst?.futPrice ?? Number((spot * 1.003).toFixed(2));
  const expiries = buildDefaultExpiries(sym);
  const selectedExpiry = expiries[0];
  const chain = generateInitialOptionChain(spot, selectedExpiry);
  return {
    symbol: sym,
    spot,
    prevClose,
    futPrice,
    expiries,
    selectedExpiryId: selectedExpiry.id,
    chain,
  };
}

export async function fetchBackendSymbolSnapshot(
  sym: string,
  restUrl: string,
  apiToken: string,
  requestedExpiry?: string,
  instruments: FnoInstrument[] = BUILTIN_FNO_INSTRUMENTS
): Promise<PaneSymbolMarketSnapshot | null> {
  const cleanBase = normalizeRestBaseUrl(restUrl);
  const headers = buildBackendHeaders(apiToken);

  let expiries = buildDefaultExpiries(sym);
  try {
    const expRes = await fetch(
      `${cleanBase}/api/expiries?symbol=${encodeURIComponent(sym)}`,
      { credentials: 'include', headers, signal: AbortSignal.timeout(2500) }
    );
    if (expRes.ok) {
      const expJson = await expRes.json();
      const parsedExps = parseBackendExpiries(expJson);
      if (parsedExps.length > 0) {
        expiries = parsedExps;
      }
    }
  } catch {
    // fallback to default expiries
  }

  const chosenExp =
    (requestedExpiry && expiries.find((e) => e.id === requestedExpiry)) || expiries[0];
  const normalizedExp = normalizeExpiryToIso(chosenExp.id || chosenExp.shortLabel);

  try {
    const res = await fetch(
      `${cleanBase}/api/option-chain?symbol=${encodeURIComponent(
        sym
      )}&expiry=${encodeURIComponent(normalizedExp)}`,
      { credentials: 'include', headers, signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const inst =
      instruments.find((i) => i.symbol.toUpperCase() === sym.toUpperCase()) ||
      getBuiltinInstrument(sym);
    const fallbackSpot = inst?.spot ?? 25000;
    const parsed = parseIncomingFeedPayload(
      json,
      [],
      fallbackSpot,
      chosenExp.daysToExpiry,
      true
    );
    if (!parsed) return null;

    const finalExpiries =
      parsed.expiries && parsed.expiries.length > 0 ? parsed.expiries : expiries;
    const parsedExpIso = parsed.expiry ? normalizeExpiryToIso(parsed.expiry) : '';
    const finalExpiryId =
      parsedExpIso && finalExpiries.some((e) => e.id === parsedExpIso)
        ? parsedExpIso
        : finalExpiries[0].id;

    return {
      symbol: sym,
      spot: parsed.spot ?? fallbackSpot,
      prevClose:
        parsed.prevClose ??
        inst?.prevClose ??
        Number(((parsed.spot ?? fallbackSpot) * 0.996).toFixed(2)),
      futPrice:
        parsed.futPrice ??
        inst?.futPrice ??
        Number(((parsed.spot ?? fallbackSpot) * 1.003).toFixed(2)),
      expiries: finalExpiries,
      selectedExpiryId: finalExpiryId,
      chain:
        parsed.chain && parsed.chain.length > 0
          ? parsed.chain
          : generateInitialOptionChain(parsed.spot ?? fallbackSpot, finalExpiries[0]),
    };
  } catch {
    return null;
  }
}

export type DrawingTool =
  | 'CROSSHAIR'
  | 'TRENDLINE'
  | 'RAY'
  | 'INFO_LINE'
  | 'EXTENDED_LINE'
  | 'TREND_ANGLE'
  | 'HORIZONTAL'
  | 'HORIZONTAL_RAY'
  | 'VERTICAL'
  | 'CROSS_LINE'
  | 'CHANNEL'
  | 'REGRESSION_TREND'
  | 'FLAT_CHANNEL'
  | 'RECTANGLE'
  | 'MEASURE'
  | 'BRUSH'
  | 'TEXT'
  | 'FIB';

export type DrawingToolCategory = 'LINES' | 'CHANNELS';

export interface DrawingSubToolMeta {
  id: DrawingTool;
  label: string;
  category: DrawingToolCategory;
  shortcut?: string;
  hint: string;
}

export const DRAWING_LINE_CHANNEL_GROUPS: {
  category: DrawingToolCategory;
  items: DrawingSubToolMeta[];
}[] = [
  {
    category: 'LINES',
    items: [
      {
        id: 'TRENDLINE',
        label: 'Trend Line',
        category: 'LINES',
        shortcut: 'Alt + T',
        hint: 'Click start & end points for Trend Line',
      },
      {
        id: 'RAY',
        label: 'Ray',
        category: 'LINES',
        hint: 'Click start point & direction for Ray',
      },
      {
        id: 'INFO_LINE',
        label: 'Info Line',
        category: 'LINES',
        hint: 'Click two points for Info Line (price, % & bars)',
      },
      {
        id: 'EXTENDED_LINE',
        label: 'Extended Line',
        category: 'LINES',
        hint: 'Click two points for Extended Line',
      },
      {
        id: 'TREND_ANGLE',
        label: 'Trend Angle',
        category: 'LINES',
        hint: 'Click two points to measure Trend Angle',
      },
      {
        id: 'HORIZONTAL',
        label: 'Horizontal Line',
        category: 'LINES',
        shortcut: 'Alt + H',
        hint: 'Click chart to place Horizontal Line',
      },
      {
        id: 'HORIZONTAL_RAY',
        label: 'Horizontal Ray',
        category: 'LINES',
        shortcut: 'Alt + J',
        hint: 'Click start point for Horizontal Ray',
      },
      {
        id: 'VERTICAL',
        label: 'Vertical Line',
        category: 'LINES',
        shortcut: 'Alt + V',
        hint: 'Click candle to place Vertical Line',
      },
      {
        id: 'CROSS_LINE',
        label: 'Cross Line',
        category: 'LINES',
        shortcut: 'Alt + C',
        hint: 'Click chart to place Cross Line',
      },
    ],
  },
  {
    category: 'CHANNELS',
    items: [
      {
        id: 'CHANNEL',
        label: 'Parallel Channel',
        category: 'CHANNELS',
        hint: 'Click two points to create Parallel Channel',
      },
      {
        id: 'REGRESSION_TREND',
        label: 'Regression Trend',
        category: 'CHANNELS',
        hint: 'Click start & end candles for Regression Trend',
      },
      {
        id: 'FLAT_CHANNEL',
        label: 'Flat Top/Bottom',
        category: 'CHANNELS',
        hint: 'Click two points for Flat Top/Bottom channel',
      },
    ],
  },
];

export const ALL_LINE_CHANNEL_TOOLS: DrawingSubToolMeta[] =
  DRAWING_LINE_CHANNEL_GROUPS.flatMap((g) => g.items);

export const DRAWING_SHORTCUT_MAP: Record<string, DrawingTool> = {
  t: 'TRENDLINE',
  h: 'HORIZONTAL',
  j: 'HORIZONTAL_RAY',
  v: 'VERTICAL',
  c: 'CROSS_LINE',
};

export function isLineOrChannelTool(tool: DrawingTool): boolean {
  return ALL_LINE_CHANNEL_TOOLS.some((item) => item.id === tool);
}

export interface LinearRegressionChannelResult {
  startIdx: number;
  endIdx: number;
  startMidPrice: number;
  endMidPrice: number;
  bandOffset: number;
  pearsonR: number;
}

export function computeLinearRegressionChannel(
  startLogical: number,
  endLogical: number,
  fallbackStartPrice: number,
  fallbackEndPrice: number,
  bars: CandleBar[]
): LinearRegressionChannelResult {
  if (bars.length === 0) {
    return {
      startIdx: Math.round(startLogical),
      endIdx: Math.round(endLogical),
      startMidPrice: fallbackStartPrice,
      endMidPrice: fallbackEndPrice,
      bandOffset: Math.max(Math.abs(fallbackStartPrice) * 0.015, 1),
      pearsonR: 0,
    };
  }

  const rawMin = Math.min(Math.round(startLogical), Math.round(endLogical));
  const rawMax = Math.max(Math.round(startLogical), Math.round(endLogical));
  const startIdx = Math.max(0, Math.min(bars.length - 1, rawMin));
  const endIdx = Math.max(0, Math.min(bars.length - 1, rawMax));
  const count = endIdx - startIdx + 1;

  if (count < 2) {
    const bar = bars[startIdx];
    return {
      startIdx,
      endIdx,
      startMidPrice: fallbackStartPrice,
      endMidPrice: fallbackEndPrice,
      bandOffset: Math.max((bar.high - bar.low) * 1.2, bar.close * 0.01, 0.5),
      pearsonR: 0,
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    sumX += i - startIdx;
    sumY += bars[i].close;
  }
  const meanX = sumX / count;
  const meanY = sumY / count;

  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    const dx = i - startIdx - meanX;
    const dy = bars[i].close - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  const pearsonR = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;

  let sqErr = 0;
  let maxDeviation = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    const x = i - startIdx;
    const fitted = intercept + slope * x;
    const closeErr = bars[i].close - fitted;
    sqErr += closeErr * closeErr;
    maxDeviation = Math.max(
      maxDeviation,
      Math.abs(bars[i].high - fitted),
      Math.abs(fitted - bars[i].low)
    );
  }
  const stdDev = Math.sqrt(sqErr / count);
  const bandOffset = Math.max(stdDev * 2, maxDeviation * 0.85, meanY * 0.004, 0.5);

  const startMidPrice = intercept;
  const endMidPrice = intercept + slope * (endIdx - startIdx);

  return {
    startIdx,
    endIdx,
    startMidPrice,
    endMidPrice,
    bandOffset,
    pearsonR,
  };
}

export function computeAutoFlatChannelPrice(
  p1Logical: number,
  p1Price: number,
  p2Logical: number,
  p2Price: number,
  bars: CandleBar[]
): number {
  const refPrice = Math.max((Math.abs(p1Price) + Math.abs(p2Price)) * 0.5, 1);
  if (bars.length === 0) {
    return Number((Math.max(p1Price, p2Price) + refPrice * 0.02).toFixed(2));
  }

  const i1 = Math.max(0, Math.min(bars.length - 1, Math.round(Math.min(p1Logical, p2Logical))));
  const i2 = Math.max(0, Math.min(bars.length - 1, Math.round(Math.max(p1Logical, p2Logical))));
  const span = Math.max(Math.abs(p2Logical - p1Logical), 1e-6);

  let maxHigh = bars[i1].high;
  let minLow = bars[i1].low;
  let maxAbove = 0;
  let maxBelow = 0;

  for (let i = i1; i <= i2; i++) {
    if (bars[i].high > maxHigh) maxHigh = bars[i].high;
    if (bars[i].low < minLow) minLow = bars[i].low;
    const t = p2Logical === p1Logical ? 0 : (i - p1Logical) / (p2Logical - p1Logical);
    const baseAtI = p1Price + (p2Price - p1Price) * Math.max(0, Math.min(1, t));
    maxAbove = Math.max(maxAbove, bars[i].high - baseAtI);
    maxBelow = Math.max(maxBelow, baseAtI - bars[i].low);
  }

  if (span < 1) {
    return Number((Math.max(p1Price, p2Price) + refPrice * 0.02).toFixed(2));
  }

  return Number((maxAbove >= maxBelow ? maxHigh : minLow).toFixed(2));
}

export const CHART_ANNOTATIONS_STORAGE_KEY = 'option_chalisa_chart_annotations_v1';

export function normalizeChartAnnotationScopeKey(rawKey: string): string {
  const parts = rawKey.split('|');
  if (
    parts.length === 4 &&
    ALL_TIMEFRAMES.includes(parts[3] as CandleTimeframe)
  ) {
    return `${parts[0].toUpperCase()}|${parts[1]}|${parts[2]}`;
  }
  if (parts.length >= 1 && parts[0]) {
    parts[0] = parts[0].toUpperCase();
    return parts.join('|');
  }
  return rawKey;
}

export function loadPersistedChartAnnotationsMap<T = unknown>(): Record<string, T[]> {
  try {
    const raw = window.localStorage.getItem(CHART_ANNOTATIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, T[]> = {};
    const seenIdsByKey = new Map<string, Set<string>>();

    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(v)) continue;
      const normKey = normalizeChartAnnotationScopeKey(k);
      if (!clean[normKey]) {
        clean[normKey] = [];
        seenIdsByKey.set(normKey, new Set<string>());
      }
      const seen = seenIdsByKey.get(normKey)!;
      for (const item of v) {
        const itemId =
          item && typeof item === 'object' && 'id' in (item as Record<string, unknown>)
            ? String((item as Record<string, unknown>).id)
            : '';
        if (itemId && seen.has(itemId)) continue;
        if (itemId) seen.add(itemId);
        clean[normKey].push(item as T);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function persistChartAnnotationsMap<T = unknown>(
  map: Record<string, T[]>
): void {
  try {
    const pruned: Record<string, T[]> = {};
    for (const [k, v] of Object.entries(map)) {
      if (Array.isArray(v) && v.length > 0) {
        pruned[normalizeChartAnnotationScopeKey(k)] = v;
      }
    }
    window.localStorage.setItem(
      CHART_ANNOTATIONS_STORAGE_KEY,
      JSON.stringify(pruned)
    );
  } catch {
    // ignore storage quota errors
  }
}

export * from './marketBiasEngine';



