import {
  ExpiryOption,
  OptionChainRow,
  OptionContractData,
  OptionType,
} from '../types/options';
import { blackScholes } from './blackScholes';

export interface ParsedFeedPayload {
  symbol?: string;
  expiry?: string;
  expiries?: ExpiryOption[];
  spot?: number;
  prevClose?: number;
  futPrice?: number;
  indiaVix?: number;
  ivp?: number;
  pcr?: number;
  maxPain?: number;
  chain?: OptionChainRow[];
  isEmptyRows?: boolean;
  error?: string;
}

export function isRateLimitedErrorMessage(msg?: string): boolean {
  if (!msg) return false;
  return /too many requests|rate[\s_-]*limit|\bhttp\s*429\b|\b429\b/i.test(msg);
}

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * Normalizes expiry labels like "23 Nov", "23 Nov (Weekly)", or "23-Nov-2026"
 * to "YYYY-MM-DD" when sending backend REST / WebSocket requests.
 */
export function normalizeExpiryToIso(
  expiryInput: string,
  referenceDate: Date = new Date()
): string {
  const trimmed = expiryInput.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const match = trimmed.match(
    /^(\d{1,2})[\s-]+([A-Za-z]{3,9})(?:[\s,-]+(\d{2,4}))?/
  );
  if (!match) {
    return trimmed;
  }

  const day = Number(match[1]);
  const monthKey = match[2].slice(0, 3).toLowerCase();
  const monthIdx = MONTH_MAP[monthKey];
  if (!Number.isFinite(day) || day < 1 || day > 31 || monthIdx === undefined) {
    return trimmed;
  }

  let year: number;
  if (match[3]) {
    const rawYear = Number(match[3]);
    year = rawYear < 100 ? 2000 + rawYear : rawYear;
  } else {
    year = referenceDate.getFullYear();
    const candidate = new Date(year, monthIdx, day);
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    if (referenceDate.getTime() - candidate.getTime() > thirtyDaysMs) {
      year += 1;
    }
  }

  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function toFiniteNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

const MAX_REASONABLE_PCR = 25;

/**
 * Computes PCR safely from chain OI (`total_put_oi / total_call_oi`) when `total_call_oi > 0`.
 * Prevents abnormal values (e.g. 3296.00) when Call OI is near-zero or backend sends bad PCR.
 */
export function computeSafePCR(
  chain: OptionChainRow[],
  backendPcr?: number
): number {
  let totalCallOI = 0;
  let totalPutOI = 0;
  for (const row of chain) {
    const cOi = Number.isFinite(row.call.oi) && row.call.oi > 0 ? row.call.oi : 0;
    const pOi = Number.isFinite(row.put.oi) && row.put.oi > 0 ? row.put.oi : 0;
    totalCallOI += cOi;
    totalPutOI += pOi;
  }

  if (totalCallOI > 0) {
    const ratio = totalPutOI / totalCallOI;
    if (Number.isFinite(ratio) && ratio >= 0 && ratio <= MAX_REASONABLE_PCR) {
      return Number(ratio.toFixed(2));
    }
  }

  if (
    backendPcr !== undefined &&
    Number.isFinite(backendPcr) &&
    backendPcr >= 0 &&
    backendPcr <= MAX_REASONABLE_PCR
  ) {
    return Number(backendPcr.toFixed(2));
  }

  return 0;
}

function getTodayIsoDate(referenceDate: Date = new Date()): string {
  return referenceDate.toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata',
  });
}

function formatShortDateFromIso(isoDate: string): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) return isoDate;
  return new Date(ms).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
  });
}

function daysBetweenIsoDates(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 1;
  return Math.max(0, Math.round((toMs - fromMs) / 86400000));
}

/**
 * Parses `/api/expiries?symbol=...` or expiry lists embedded in `/api/option-chain`
 * into valid sorted future `ExpiryOption[]`, stripping out past/invalid dates.
 */
export function parseBackendExpiries(
  rawData: unknown,
  referenceDate: Date = new Date()
): ExpiryOption[] {
  if (!rawData) return [];

  let list: unknown[] | null = null;
  if (Array.isArray(rawData)) {
    list = rawData;
  } else if (isPlainObject(rawData)) {
    const root = rawData;
    const nestedData = isPlainObject(root.data) ? root.data : undefined;
    const nestedRec = isPlainObject(root.records) ? root.records : undefined;
    const candidates = [
      root.expiries,
      root.expiry_dates,
      root.expiryDates,
      root.dates,
      root.data,
      nestedData?.expiries,
      nestedData?.expiry_dates,
      nestedData?.expiryDates,
      nestedRec?.expiryDates,
    ];
    for (const c of candidates) {
      if (Array.isArray(c)) {
        list = c;
        break;
      }
    }
  }

  if (!list || list.length === 0) return [];

  const todayIso = getTodayIsoDate(referenceDate);
  const byIso = new Map<string, ExpiryOption>();

  for (const item of list) {
    let rawDate = '';
    let explicitLabel: string | undefined;
    let explicitDte: number | undefined;
    let explicitMonthly: boolean | undefined;

    if (typeof item === 'string') {
      rawDate = item.trim();
    } else if (isPlainObject(item)) {
      const candidate =
        item.id ??
        item.expiry ??
        item.expiry_date ??
        item.expiryDate ??
        item.date ??
        item.value;
      if (typeof candidate === 'string') {
        rawDate = candidate.trim();
      }
      if (typeof item.label === 'string' && item.label.trim()) {
        explicitLabel = item.label.trim();
      }
      explicitDte = toFiniteNumber(item.daysToExpiry ?? item.days_to_expiry ?? item.dte);
      if (typeof item.isMonthly === 'boolean') explicitMonthly = item.isMonthly;
      else if (typeof item.is_monthly === 'boolean') explicitMonthly = item.is_monthly;
    }

    if (!rawDate) continue;
    const iso = normalizeExpiryToIso(rawDate, referenceDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;

    // Exclude past dates so expired contracts are never selected
    if (iso < todayIso) continue;

    const shortLabel = formatShortDateFromIso(iso);
    const daysToExpiry =
      explicitDte !== undefined
        ? Math.max(0, Math.round(explicitDte))
        : daysBetweenIsoDates(todayIso, iso);
    const isMonthly = explicitMonthly ?? false;

    byIso.set(iso, {
      id: iso,
      label: explicitLabel ?? `${shortLabel} (${isMonthly ? 'Monthly' : 'Expiry'})`,
      shortLabel,
      daysToExpiry,
      isMonthly,
      ivMultiplier: 1.0,
    });
  }

  const sorted = Array.from(byIso.values()).sort((a, b) => a.id.localeCompare(b.id));
  return sorted.map((exp, idx) => ({
    ...exp,
    ivMultiplier: Number(Math.max(0.88, 1.0 - idx * 0.03).toFixed(2)),
  }));
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Flattens Upstox-style { market_data: {...}, option_greeks: {...} }
 * or returns the raw side object directly.
 */
function flattenSidePayload(
  rawSide: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!rawSide) return undefined;
  const marketData = isPlainObject(rawSide.market_data)
    ? rawSide.market_data
    : undefined;
  const optionGreeks = isPlainObject(rawSide.option_greeks)
    ? rawSide.option_greeks
    : undefined;

  if (!marketData && !optionGreeks) {
    return rawSide;
  }

  return {
    ...rawSide,
    ...(marketData ?? {}),
    ...(optionGreeks ?? {}),
  };
}

function normalizeContract(
  raw: Record<string, unknown> | undefined,
  existing: OptionContractData | undefined,
  strike: number,
  spot: number,
  daysToExpiry: number,
  type: OptionType
): OptionContractData {
  const src = flattenSidePayload(raw) || {};

  const oi =
    toFiniteNumber(src.oi ?? src.openInterest ?? src.open_interest ?? src.OI) ??
    existing?.oi ??
    0;

  const prevOi = toFiniteNumber(
    src.prev_oi ?? src.prevOi ?? src.previous_oi ?? src.prevOpenInterest
  );

  let oiChange = toFiniteNumber(
    src.oiChange ??
      src.oi_change ??
      src.changeinOpenInterest ??
      src.change_in_oi ??
      src.oi_chg
  );
  if (oiChange === undefined) {
    if (prevOi !== undefined) {
      oiChange = oi - prevOi;
    } else {
      oiChange = existing?.oiChange ?? 0;
    }
  }

  let oiChangePct = toFiniteNumber(
    src.oiChangePct ??
      src.oi_change_pct ??
      src.pchangeinOpenInterest ??
      src.oi_chg_pct
  );
  if (oiChangePct === undefined) {
    const basePrevOi = prevOi !== undefined ? prevOi : oi - oiChange;
    if (basePrevOi > 0) {
      oiChangePct = Number(((oiChange / basePrevOi) * 100).toFixed(1));
    } else if (oi > 0) {
      oiChangePct = Number(((oiChange / oi) * 100).toFixed(1));
    } else {
      oiChangePct = existing?.oiChangePct ?? 0;
    }
  }

  const iv =
    toFiniteNumber(
      src.iv ?? src.impliedVolatility ?? src.implied_volatility ?? src.IV
    ) ??
    existing?.iv ??
    14.0;

  let ltp =
    toFiniteNumber(src.ltp ?? src.lastPrice ?? src.last_price ?? src.LTP) ??
    existing?.ltp ??
    0;

  // Fallback to bid/ask midpoint if ltp is 0 or absent on illiquid strikes
  if (ltp === 0) {
    const bid = toFiniteNumber(src.bid_price ?? src.bidPrice);
    const ask = toFiniteNumber(src.ask_price ?? src.askPrice);
    if (bid !== undefined && ask !== undefined && bid > 0 && ask > 0) {
      ltp = (bid + ask) / 2;
    }
  }

  const closePrice = toFiniteNumber(src.close_price ?? src.closePrice ?? src.prev_close);

  let ltpChangePct = toFiniteNumber(
    src.ltpChangePct ??
      src.ltp_change_pct ??
      src.pChange ??
      src.change_pct ??
      src.changePct
  );
  if (ltpChangePct === undefined) {
    if (closePrice !== undefined && closePrice > 0 && ltp > 0) {
      ltpChangePct = Number((((ltp - closePrice) / closePrice) * 100).toFixed(1));
    } else if (existing && existing.ltp > 0 && ltp !== existing.ltp) {
      ltpChangePct = Number((((ltp - existing.ltp) / existing.ltp) * 100).toFixed(1));
    } else {
      ltpChangePct = existing?.ltpChangePct ?? 0;
    }
  }

  const fallbackBS = blackScholes(
    spot,
    strike,
    daysToExpiry,
    iv > 0 ? iv : 14.0,
    type
  );

  const delta = toFiniteNumber(src.delta) ?? existing?.delta ?? fallbackBS.delta;
  const gamma = toFiniteNumber(src.gamma) ?? existing?.gamma ?? fallbackBS.gamma;
  const theta = toFiniteNumber(src.theta) ?? existing?.theta ?? fallbackBS.theta;
  const vega = toFiniteNumber(src.vega) ?? existing?.vega ?? fallbackBS.vega;

  const volume =
    toFiniteNumber(src.volume ?? src.totalTradedVolume ?? src.traded_volume) ??
    existing?.volume ??
    0;

  return {
    ltp: Number(ltp.toFixed(2)),
    ltpChangePct: Number(ltpChangePct.toFixed(1)),
    iv: Number(iv.toFixed(2)),
    delta: Number(delta.toFixed(3)),
    gamma: Number(gamma.toFixed(5)),
    theta: Number(theta.toFixed(2)),
    vega: Number(vega.toFixed(2)),
    oi: Math.max(0, Math.round(oi)),
    oiChange: Math.round(oiChange),
    oiChangePct: Number(oiChangePct.toFixed(1)),
    volume: Math.max(0, Math.round(volume)),
  };
}

function extractRawRows(rawData: unknown): {
  metaObj: Record<string, unknown>;
  rows: unknown[] | null;
} {
  if (Array.isArray(rawData)) {
    return { metaObj: {}, rows: rawData };
  }

  if (!isPlainObject(rawData)) {
    return { metaObj: {}, rows: null };
  }

  let obj: Record<string, unknown> = rawData;
  const envelopeKeys = ['data', 'result', 'payload', 'response'];
  for (const key of envelopeKeys) {
    const candidate = obj[key];
    if (Array.isArray(candidate)) {
      return { metaObj: obj, rows: candidate };
    }
    if (isPlainObject(candidate)) {
      obj = { ...obj, ...candidate };
      break;
    }
  }

  if (isPlainObject(obj.records)) {
    const rec = obj.records;
    obj = { ...obj, ...rec };
    if (Array.isArray(rec.data)) {
      return { metaObj: obj, rows: rec.data };
    }
  }

  if (isPlainObject(obj.filtered) && Array.isArray(obj.filtered.data)) {
    return { metaObj: obj, rows: obj.filtered.data };
  }

  const arrayKeys = [
    'chain',
    'option_chain',
    'optionChain',
    'strikes',
    'rows',
    'records',
    'data',
  ];
  for (const key of arrayKeys) {
    const candidate = obj[key];
    if (Array.isArray(candidate)) {
      return { metaObj: obj, rows: candidate };
    }
  }

  const mapKeys = ['chain', 'option_chain', 'optionChain', 'strikes', 'data'];
  for (const key of mapKeys) {
    const candidate = obj[key];
    if (isPlainObject(candidate)) {
      const entries = Object.entries(candidate);
      const strikeEntries: Record<string, unknown>[] = [];
      for (const [k, v] of entries) {
        const strikeNum = toFiniteNumber(k);
        if (strikeNum !== undefined && isPlainObject(v)) {
          strikeEntries.push({ ...v, strike: strikeNum });
        }
      }

      if (strikeEntries.length > 0) {
        return { metaObj: obj, rows: strikeEntries };
      }
    }
  }

  return { metaObj: obj, rows: null };
}

/**
 * Normalizes incoming FastAPI / Upstox REST & WebSocket JSON option chain payloads.
 * Supports Upstox rows (strike_price, underlying_spot_price, call_options / put_options with
 * market_data & option_greeks), top-level arrays, nested envelopes, strike maps, and flat rows.
 */
export function parseIncomingFeedPayload(
  rawData: unknown,
  currentChain: OptionChainRow[],
  currentSpot: number,
  daysToExpiry: number,
  replaceChain = false
): ParsedFeedPayload | null {
  if (!rawData || typeof rawData !== 'object') return null;

  const { metaObj, rows } = extractRawRows(rawData);

  // Detect explicit backend error payloads cleanly
  const explicitError =
    typeof metaObj.error === 'string' && metaObj.error.trim()
      ? metaObj.error.trim()
      : typeof metaObj.detail === 'string' && metaObj.detail.trim()
      ? metaObj.detail.trim()
      : (metaObj.status === 'error' || metaObj.ok === false) &&
        typeof metaObj.message === 'string' &&
        metaObj.message.trim()
      ? metaObj.message.trim()
      : undefined;

  if (explicitError && (!rows || rows.length === 0)) {
    return { error: explicitError };
  }

  const rawSymbol =
    metaObj.symbol ??
    metaObj.underlying ??
    metaObj.underlying_symbol ??
    metaObj.index ??
    metaObj.tradingsymbol;
  const symbol =
    typeof rawSymbol === 'string' && rawSymbol.trim()
      ? rawSymbol.trim().toUpperCase()
      : undefined;

  const rawExpiry =
    metaObj.expiry ?? metaObj.expiry_date ?? metaObj.expiryDate ?? metaObj.selected_expiry;
  const expiry =
    typeof rawExpiry === 'string' && rawExpiry.trim()
      ? normalizeExpiryToIso(rawExpiry.trim())
      : undefined;

  const expiries = parseBackendExpiries(metaObj);

  const hasOptionLegsOnRoot = Boolean(
    metaObj.call_options || metaObj.put_options || metaObj.call || metaObj.put
  );
  let spot = toFiniteNumber(
    metaObj.spot_price ??
      metaObj.underlying_spot_price ??
      metaObj.spot ??
      metaObj.spotPrice ??
      metaObj.underlyingSpotPrice ??
      metaObj.underlyingValue ??
      metaObj.underlying_value ??
      metaObj.underlying_price ??
      (hasOptionLegsOnRoot ? undefined : metaObj.ltp)
  );
  const prevClose = toFiniteNumber(
    metaObj.prevClose ?? metaObj.prev_close ?? metaObj.previous_close ?? metaObj.close
  );
  const futPrice = toFiniteNumber(
    metaObj.fut_price ??
      metaObj.futPrice ??
      metaObj.future_price ??
      metaObj.futurePrice ??
      metaObj.futures_price ??
      metaObj.futuresPrice ??
      metaObj.fut_ltp ??
      metaObj.futLtp
  );
  const indiaVix = toFiniteNumber(
    metaObj.indiaVix ?? metaObj.india_vix ?? metaObj.vix ?? metaObj.INDIAVIX
  );
  const ivp = toFiniteNumber(metaObj.ivp ?? metaObj.IVP);
  const rawPcr = toFiniteNumber(metaObj.pcr ?? metaObj.PCR);
  let pcr =
    rawPcr !== undefined && rawPcr >= 0 && rawPcr <= MAX_REASONABLE_PCR
      ? Number(rawPcr.toFixed(2))
      : undefined;
  const maxPain = toFiniteNumber(
    metaObj.maxPain ?? metaObj.max_pain ?? metaObj.max_pain_strike
  );

  // Extract row-level spot/pcr from Upstox-style array items if not at root
  if (rows && rows.length > 0) {
    for (const item of rows) {
      if (!isPlainObject(item)) continue;
      if (spot === undefined) {
        spot = toFiniteNumber(
          item.underlying_spot_price ??
            item.underlyingSpotPrice ??
            item.spot_price ??
            item.spot
        );
      }
      if (pcr === undefined) {
        const rowPcr = toFiniteNumber(item.pcr ?? item.PCR);
        if (rowPcr !== undefined && rowPcr >= 0 && rowPcr <= MAX_REASONABLE_PCR) {
          pcr = Number(rowPcr.toFixed(2));
        }
      }
      if (spot !== undefined && pcr !== undefined) break;
    }
  }

  const effectiveSpot = spot ?? currentSpot;
  let nextChain: OptionChainRow[] | undefined;
  const isEmptyRows = rows !== null && rows.length === 0;

  if (rows && rows.length > 0) {
    const existingMap = new Map<number, OptionChainRow>();
    if (!replaceChain) {
      for (const row of currentChain) {
        existingMap.set(row.strike, row);
      }
    }

    const parsedMap = new Map<number, OptionChainRow>();
    const payloadType =
      typeof metaObj.type === 'string' ? metaObj.type.toUpperCase() : '';
    const isIncrementalTick =
      !replaceChain &&
      (payloadType === 'TICK' ||
        payloadType === 'DELTA' ||
        payloadType === 'LTP_UPDATE') &&
      rows.length <= 5 &&
      currentChain.length > 0;

    if (isIncrementalTick) {
      for (const row of currentChain) {
        parsedMap.set(row.strike, row);
      }
    }

    for (const item of rows) {
      if (!isPlainObject(item)) continue;
      const strike = toFiniteNumber(
        item.strike ?? item.strikePrice ?? item.strike_price ?? item.strike_rate
      );
      if (strike === undefined || strike <= 0) continue;

      const existingRow = parsedMap.get(strike) ?? existingMap.get(strike);

      const legTypeRaw =
        item.type ?? item.option_type ?? item.optionType ?? item.instrument_type;
      if (
        typeof legTypeRaw === 'string' &&
        (legTypeRaw.toUpperCase() === 'CE' || legTypeRaw.toUpperCase() === 'PE') &&
        !item.call_options &&
        !item.put_options &&
        !item.call &&
        !item.put &&
        !item.CE &&
        !item.PE
      ) {
        const legType = legTypeRaw.toUpperCase() as OptionType;
        const baseRow: OptionChainRow = existingRow ?? {
          strike,
          call: normalizeContract(
            undefined,
            undefined,
            strike,
            effectiveSpot,
            daysToExpiry,
            'CE'
          ),
          put: normalizeContract(
            undefined,
            undefined,
            strike,
            effectiveSpot,
            daysToExpiry,
            'PE'
          ),
        };
        if (legType === 'CE') {
          parsedMap.set(strike, {
            ...baseRow,
            call: normalizeContract(
              item,
              baseRow.call,
              strike,
              effectiveSpot,
              daysToExpiry,
              'CE'
            ),
          });
        } else {
          parsedMap.set(strike, {
            ...baseRow,
            put: normalizeContract(
              item,
              baseRow.put,
              strike,
              effectiveSpot,
              daysToExpiry,
              'PE'
            ),
          });
        }
        continue;
      }

      const rawCall = (item.call_options ??
        item.callOptions ??
        item.call ??
        item.CE ??
        item.ce) as Record<string, unknown> | undefined;
      const rawPut = (item.put_options ??
        item.putOptions ??
        item.put ??
        item.PE ??
        item.pe) as Record<string, unknown> | undefined;

      const flatCall: Record<string, unknown> | undefined =
        isPlainObject(rawCall)
          ? rawCall
          : item.ce_ltp !== undefined ||
            item.ce_oi !== undefined ||
            item.call_ltp !== undefined
          ? {
              ltp: item.ce_ltp ?? item.call_ltp,
              ltpChangePct: item.ce_ltp_chg_pct ?? item.call_ltp_chg_pct,
              iv: item.ce_iv ?? item.call_iv,
              delta: item.ce_delta ?? item.call_delta,
              gamma: item.ce_gamma ?? item.call_gamma,
              theta: item.ce_theta ?? item.call_theta,
              vega: item.ce_vega ?? item.call_vega,
              oi: item.ce_oi ?? item.call_oi,
              oiChange: item.ce_oi_chg ?? item.call_oi_chg,
              oiChangePct: item.ce_oi_chg_pct ?? item.call_oi_chg_pct,
            }
          : undefined;

      const flatPut: Record<string, unknown> | undefined =
        isPlainObject(rawPut)
          ? rawPut
          : item.pe_ltp !== undefined ||
            item.pe_oi !== undefined ||
            item.put_ltp !== undefined
          ? {
              ltp: item.pe_ltp ?? item.put_ltp,
              ltpChangePct: item.pe_ltp_chg_pct ?? item.put_ltp_chg_pct,
              iv: item.pe_iv ?? item.put_iv,
              delta: item.pe_delta ?? item.put_delta,
              gamma: item.pe_gamma ?? item.put_gamma,
              theta: item.pe_theta ?? item.put_theta,
              vega: item.pe_vega ?? item.put_vega,
              oi: item.pe_oi ?? item.put_oi,
              oiChange: item.pe_oi_chg ?? item.put_oi_chg,
              oiChangePct: item.pe_oi_chg_pct ?? item.put_oi_chg_pct,
            }
          : undefined;

      parsedMap.set(strike, {
        strike,
        call: normalizeContract(
          flatCall,
          existingRow?.call,
          strike,
          effectiveSpot,
          daysToExpiry,
          'CE'
        ),
        put: normalizeContract(
          flatPut,
          existingRow?.put,
          strike,
          effectiveSpot,
          daysToExpiry,
          'PE'
        ),
      });
    }

    if (parsedMap.size > 0) {
      nextChain = Array.from(parsedMap.values()).sort((a, b) => a.strike - b.strike);
    }
  }

  return {
    symbol,
    expiry,
    expiries: expiries.length > 0 ? expiries : undefined,
    spot,
    prevClose,
    futPrice,
    indiaVix,
    ivp,
    pcr,
    maxPain,
    chain: nextChain,
    isEmptyRows,
    error: explicitError,
  };
}
