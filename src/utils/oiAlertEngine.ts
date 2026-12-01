import {
  OiAlertConfig,
  OiAlertSource,
  OiDropAlert,
  OptionChainRow,
  OptionType,
} from '../types/options';
import {
  deriveOiAlertsWsUrl as deriveOiAlertsWsFromBase,
  normalizeRestBaseUrl,
} from './backendConfig';

export const OI_ALERT_INDEX_LIST = [
  'NIFTY',
  'BANKNIFTY',
  'FINNIFTY',
  'MIDCPNIFTY',
  'NIFTYNXT50',
  'SENSEX',
] as const;

export const OI_ALERT_INDEX_SET = new Set<string>(OI_ALERT_INDEX_LIST);

export const MIN_CONFIGURABLE_OI_DROP = 100_000; // 1 Lakh
export const ONE_LAKH = 100_000;
export const ONE_CRORE = 10_000_000;

export const OI_DROP_PRESETS: Array<{ label: string; value: number }> = [
  { label: '1 Lakh', value: 100_000 },
  { label: '5 Lakh', value: 500_000 },
  { label: '10 Lakh', value: 1_000_000 },
  { label: '25 Lakh', value: 2_500_000 },
  { label: '50 Lakh', value: 5_000_000 },
  { label: '1 Crore', value: 10_000_000 },
];

export const DEFAULT_OI_ALERT_CONFIG: OiAlertConfig = {
  minDrop: ONE_LAKH,
  maxDrop: null, // null => 1 Crore+ (no upper cap)
  soundEnabled: true,
};

export function formatOiDropCompact(contracts: number): string {
  const abs = Math.abs(contracts);
  if (abs >= ONE_CRORE) {
    return `${(abs / ONE_CRORE).toFixed(2)} Cr`;
  }
  if (abs >= ONE_LAKH) {
    return `${(abs / ONE_LAKH).toFixed(2)} L`;
  }
  return abs.toLocaleString('en-IN');
}

export function formatIndianContracts(contracts: number): string {
  return Math.round(contracts).toLocaleString('en-IN');
}

export function formatIstTimestamp(ms = Date.now()): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export interface NseMarketStatus {
  isMarketOpen: boolean;
  isWeekday: boolean;
  weekday: string;
  istTimeLabel: string;
}

const NSE_WEEKDAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
const NSE_OPEN_MINUTES = 9 * 60 + 15; // 09:15 AM IST
const NSE_CLOSE_MINUTES = 15 * 60 + 30; // 03:30 PM IST

export function getNseMarketStatus(nowMs = Date.now()): NseMarketStatus {
  const dt = new Date(nowMs);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);

  let weekday = '';
  let hour = 0;
  let minute = 0;

  for (const part of parts) {
    if (part.type === 'weekday') weekday = part.value;
    else if (part.type === 'hour') hour = Number(part.value) % 24;
    else if (part.type === 'minute') minute = Number(part.value);
  }

  const isWeekday = NSE_WEEKDAYS.has(weekday);
  const totalMinutes = hour * 60 + minute;
  const isMarketOpen =
    isWeekday &&
    totalMinutes >= NSE_OPEN_MINUTES &&
    totalMinutes <= NSE_CLOSE_MINUTES;

  return {
    isMarketOpen,
    isWeekday,
    weekday,
    istTimeLabel: formatIstTimestamp(nowMs),
  };
}

export function isNseMarketOpenIst(nowMs = Date.now()): boolean {
  return getNseMarketStatus(nowMs).isMarketOpen;
}

export function deriveOiAlertsWsUrl(baseWsUrl: string): string {
  return deriveOiAlertsWsFromBase(baseWsUrl);
}

export function deriveOiAlertsRestUrl(baseRestUrl: string): string {
  const cleanBase = normalizeRestBaseUrl(baseRestUrl);
  return `${cleanBase}/api/oi-alerts`;
}

let sharedAudioCtx: AudioContext | null = null;

export function playOiDropChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const playTone = (freq: number, startOffset: number, duration: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Crisp dual-tone alert chime
    playTone(987.77, 0, 0.14, 0.14); // B5
    playTone(740.0, 0.11, 0.22, 0.16); // F#5
  } catch {
    // Ignore audio context restrictions before user gesture
  }
}

export function matchesOiDropConfig(
  dropAmount: number,
  config: OiAlertConfig
): boolean {
  if (!Number.isFinite(dropAmount) || dropAmount <= 0) return false;
  const minVal = Math.max(10_000, config.minDrop);
  if (dropAmount < minVal) return false;
  if (config.maxDrop !== null && config.maxDrop >= minVal && dropAmount > config.maxDrop) {
    return false;
  }
  return true;
}

function toNum(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val.replace(/,/g, ''));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function normalizeOptionType(val: unknown): OptionType | null {
  if (typeof val !== 'string') return null;
  const upper = val.trim().toUpperCase();
  if (upper === 'CE' || upper === 'CALL' || upper === 'C') return 'CE';
  if (upper === 'PE' || upper === 'PUT' || upper === 'P') return 'PE';
  return null;
}

export function parseBackendOiAlertPayload(
  raw: unknown,
  source: OiAlertSource
): OiDropAlert[] {
  if (!raw || typeof raw !== 'object') return [];
  if (!isNseMarketOpenIst()) return [];

  let items: unknown[] = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.alerts)) items = obj.alerts;
    else if (Array.isArray(obj.data)) items = obj.data;
    else if (Array.isArray(obj.items)) items = obj.items;
    else if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
      const inner = obj.data as Record<string, unknown>;
      if (Array.isArray(inner.alerts)) items = inner.alerts;
      else items = [inner];
    } else if (
      obj.strike !== undefined ||
      obj.strike_price !== undefined ||
      obj.oi_drop !== undefined ||
      obj.tick_drop !== undefined ||
      obj.drop !== undefined
    ) {
      items = [obj];
    }
  }

  const nowMs = Date.now();
  const parsed: OiDropAlert[] = [];

  for (const entry of items) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;

    // Skip any alert explicitly marked as cumulative/after-hours
    if (obj.is_cumulative === true || obj.cumulative === true) {
      continue;
    }

    const rawSymbol = String(
      obj.symbol ?? obj.underlying ?? obj.index ?? obj.instrument ?? 'NIFTY'
    )
      .trim()
      .toUpperCase();
    if (!rawSymbol) continue;

    // Only accept supported F&O indices (plus BANKEX if backend emits index alerts)
    if (!OI_ALERT_INDEX_SET.has(rawSymbol) && rawSymbol !== 'BANKEX') {
      continue;
    }

    const strike = toNum(obj.strike ?? obj.strike_price ?? obj.strikePrice);
    const optionType = normalizeOptionType(
      obj.option_type ?? obj.optionType ?? obj.type ?? obj.side
    );
    if (!strike || strike <= 0 || !optionType) continue;

    const prevOi =
      toNum(obj.prev_oi ?? obj.prevOi ?? obj.previous_oi ?? obj.prev_tick_oi) ?? 0;
    const currentOi = toNum(obj.current_oi ?? obj.currentOi ?? obj.oi) ?? 0;

    // Only accept sudden tick drop fields or consecutive (prev_oi - current_oi);
    // never fall back to cumulative intraday oi_change from previous close.
    let dropAmount = toNum(
      obj.tick_drop ??
        obj.tickDrop ??
        obj.oi_drop ??
        obj.oiDrop ??
        obj.drop ??
        obj.drop_amount ??
        obj.unwound
    );
    if (dropAmount === undefined && prevOi > currentOi && prevOi > 0 && currentOi > 0) {
      dropAmount = prevOi - currentOi;
    }
    if (dropAmount === undefined || dropAmount <= 0) continue;
    dropAmount = Math.abs(dropAmount);

    const computedPrev = prevOi > 0 ? prevOi : currentOi + dropAmount;
    const rawPct = toNum(obj.drop_pct ?? obj.dropPct);
    const dropPct =
      rawPct !== undefined
        ? Math.abs(rawPct)
        : computedPrev > 0
        ? (dropAmount / computedPrev) * 100
        : 0;

    const expiry = String(obj.expiry ?? obj.expiry_date ?? '').trim();
    const rawTs = obj.timestamp ?? obj.ts ?? obj.time;
    const timestamp =
      typeof rawTs === 'string' && rawTs.trim()
        ? rawTs.trim()
        : formatIstTimestamp(nowMs);

    const stableId =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `${rawSymbol}-${strike}-${optionType}-${Math.round(dropAmount)}-${timestamp}`;

    parsed.push({
      id: stableId,
      symbol: rawSymbol,
      expiry,
      strike,
      optionType,
      dropAmount: Math.round(dropAmount),
      dropPct: Number(dropPct.toFixed(1)),
      prevOi: Math.round(computedPrev),
      currentOi: Math.round(currentOi > 0 ? currentOi : Math.max(computedPrev - dropAmount, 0)),
      timestamp,
      createdAtMs: nowMs,
      source,
      read: false,
    });
  }

  return parsed;
}

export interface SeenOiAlertRecord {
  oi: number;
  timestampMs: number;
}

export function detectChainOiDrops(params: {
  symbol: string;
  expiry: string;
  nextChain: OptionChainRow[];
  config: OiAlertConfig;
  source: OiAlertSource;
  liveOiMap: Map<string, number>;
  seenMap: Map<string, SeenOiAlertRecord>;
}): OiDropAlert[] {
  const { symbol, expiry, nextChain, config, source, liveOiMap, seenMap } = params;
  const normalizedSym = symbol.trim().toUpperCase();
  if (!OI_ALERT_INDEX_SET.has(normalizedSym)) return [];
  if (nextChain.length === 0) return [];
  if (source === 'MOCK_SIM') return [];

  const nowMs = Date.now();
  const marketOpen = isNseMarketOpenIst(nowMs);
  const timestamp = formatIstTimestamp(nowMs);
  const alerts: OiDropAlert[] = [];

  const inspectContract = (
    strike: number,
    optionType: OptionType,
    currOi: number
  ) => {
    if (!Number.isFinite(currOi) || currOi <= 0) return;

    const key = `${normalizedSym}::${expiry}::${strike}::${optionType}`;
    const prevTickOi = liveOiMap.get(key);

    // Always record the latest verified live OI tick so consecutive comparisons stay accurate
    liveOiMap.set(key, currOi);

    // Do not alert outside NSE market hours or on the initial live baseline tick
    if (!marketOpen) return;
    if (prevTickOi === undefined || prevTickOi <= 0) return;

    const tickDrop = prevTickOi - currOi;
    if (!matchesOiDropConfig(tickDrop, config)) return;

    const lastSeen = seenMap.get(key);
    if (
      lastSeen !== undefined &&
      nowMs - lastSeen.timestampMs < 1500 &&
      lastSeen.oi === currOi
    ) {
      return;
    }

    seenMap.set(key, {
      oi: currOi,
      timestampMs: nowMs,
    });

    const pct = (tickDrop / prevTickOi) * 100;

    alerts.push({
      id: `oi-${normalizedSym}-${strike}-${optionType}-${nowMs}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      symbol: normalizedSym,
      expiry,
      strike,
      optionType,
      dropAmount: Math.round(tickDrop),
      dropPct: Number(pct.toFixed(1)),
      prevOi: Math.round(prevTickOi),
      currentOi: Math.round(currOi),
      timestamp,
      createdAtMs: nowMs,
      source,
      read: false,
    });
  };

  for (const row of nextChain) {
    inspectContract(row.strike, 'CE', row.call.oi);
    inspectContract(row.strike, 'PE', row.put.oi);
  }

  return alerts;
}
