export type InstrumentCategory = 'INDEX' | 'STOCK';

export interface FnoInstrument {
  symbol: string;
  name: string;
  category: InstrumentCategory;
  lotSize: number;
  strikeStep: number;
  spot: number;
  prevClose: number;
  futPrice: number;
  vix: number;
  ivp: number;
}

export const BUILTIN_FNO_INDICES: FnoInstrument[] = [
  {
    symbol: 'NIFTY',
    name: 'Nifty 50 Index',
    category: 'INDEX',
    lotSize: 65,
    strikeStep: 50,
    spot: 25349.65,
    prevClose: 25801.17,
    futPrice: 25412.8,
    vix: 14.82,
    ivp: 42,
  },
  {
    symbol: 'BANKNIFTY',
    name: 'Nifty Bank Index',
    category: 'INDEX',
    lotSize: 30,
    strikeStep: 100,
    spot: 52180.4,
    prevClose: 52964.55,
    futPrice: 52310.0,
    vix: 16.4,
    ivp: 48,
  },
  {
    symbol: 'FINNIFTY',
    name: 'Nifty Financial Services',
    category: 'INDEX',
    lotSize: 65,
    strikeStep: 50,
    spot: 23890.1,
    prevClose: 24202.7,
    futPrice: 23945.25,
    vix: 15.1,
    ivp: 44,
  },
  {
    symbol: 'MIDCPNIFTY',
    name: 'Nifty Midcap Select',
    category: 'INDEX',
    lotSize: 120,
    strikeStep: 25,
    spot: 12645.75,
    prevClose: 12844.15,
    futPrice: 12678.5,
    vix: 17.8,
    ivp: 51,
  },
  {
    symbol: 'NIFTYNXT50',
    name: 'Nifty Next 50 Index',
    category: 'INDEX',
    lotSize: 25,
    strikeStep: 100,
    spot: 69420.5,
    prevClose: 70245.1,
    futPrice: 69595.0,
    vix: 16.2,
    ivp: 46,
  },
  {
    symbol: 'SENSEX',
    name: 'BSE Sensex 30',
    category: 'INDEX',
    lotSize: 20,
    strikeStep: 100,
    spot: 83145.25,
    prevClose: 84485.9,
    futPrice: 83340.0,
    vix: 14.95,
    ivp: 41,
  },
  {
    symbol: 'BANKEX',
    name: 'BSE Bankex',
    category: 'INDEX',
    lotSize: 30,
    strikeStep: 100,
    spot: 59412.6,
    prevClose: 60218.3,
    futPrice: 59555.0,
    vix: 16.1,
    ivp: 47,
  },
];

function makeStock(
  symbol: string,
  name: string,
  lotSize: number,
  strikeStep: number,
  spot: number,
  chgPct = -0.85
): FnoInstrument {
  const prevClose = Number((spot / (1 + chgPct / 100)).toFixed(2));
  const futPrice = Number((spot * 1.0032).toFixed(2));
  return {
    symbol,
    name,
    category: 'STOCK',
    lotSize,
    strikeStep,
    spot,
    prevClose,
    futPrice,
    vix: 15.6,
    ivp: 45,
  };
}

export const BUILTIN_FNO_STOCKS: FnoInstrument[] = [
  makeStock('RELIANCE', 'Reliance Industries Ltd', 500, 20, 1286.4, -1.12),
  makeStock('HDFCBANK', 'HDFC Bank Ltd', 550, 20, 1742.85, -0.64),
  makeStock('ICICIBANK', 'ICICI Bank Ltd', 700, 20, 1294.5, -0.48),
  makeStock('INFY', 'Infosys Ltd', 400, 20, 1876.2, 0.74),
  makeStock('TCS', 'Tata Consultancy Services Ltd', 175, 50, 4148.6, 0.52),
  makeStock('SBIN', 'State Bank of India', 750, 10, 816.45, -1.35),
  makeStock('AXISBANK', 'Axis Bank Ltd', 625, 20, 1152.3, -1.08),
  makeStock('KOTAKBANK', 'Kotak Mahindra Bank Ltd', 400, 20, 1768.9, -0.72),
  makeStock('LT', 'Larsen & Toubro Ltd', 150, 50, 3584.2, -0.95),
  makeStock('ITC', 'ITC Ltd', 1600, 5, 474.8, 0.35),
  makeStock('BHARTIARTL', 'Bharti Airtel Ltd', 475, 20, 1592.4, 0.88),
  makeStock('BAJFINANCE', 'Bajaj Finance Ltd', 125, 100, 6845.5, -1.42),
  makeStock('BAJAJFINSV', 'Bajaj Finserv Ltd', 500, 20, 1642.75, -1.18),
  makeStock('HINDUNILVR', 'Hindustan Unilever Ltd', 300, 20, 2465.1, 0.24),
  makeStock('MARUTI', 'Maruti Suzuki India Ltd', 50, 100, 11240.0, -0.91),
  makeStock('M&M', 'Mahindra & Mahindra Ltd', 350, 50, 2945.6, 1.14),
  makeStock('TATAMOTORS', 'Tata Motors Ltd', 550, 10, 794.3, -1.86),
  makeStock('TATASTEEL', 'Tata Steel Ltd', 5500, 2.5, 146.85, -1.54),
  makeStock('SUNPHARMA', 'Sun Pharmaceutical Industries', 350, 20, 1812.4, 0.62),
  makeStock('NTPC', 'NTPC Ltd', 1500, 5, 368.9, -0.78),
  makeStock('POWERGRID', 'Power Grid Corporation of India', 1800, 5, 322.15, -0.55),
  makeStock('ONGC', 'Oil & Natural Gas Corp', 2250, 5, 256.4, -1.22),
  makeStock('COALINDIA', 'Coal India Ltd', 1050, 5, 418.7, -0.68),
  makeStock('ADANIENT', 'Adani Enterprises Ltd', 300, 50, 2418.5, -2.34),
  makeStock('ADANIPORTS', 'Adani Ports & SEZ Ltd', 400, 20, 1245.8, -1.92),
  makeStock('HCLTECH', 'HCL Technologies Ltd', 350, 20, 1864.25, 0.81),
  makeStock('WIPRO', 'Wipro Ltd', 3000, 5, 564.1, 0.44),
  makeStock('TECHM', 'Tech Mahindra Ltd', 600, 20, 1692.3, 0.69),
  makeStock('TITAN', 'Titan Company Ltd', 175, 50, 3284.7, -0.94),
  makeStock('ASIANPAINT', 'Asian Paints Ltd', 200, 20, 2498.4, -1.15),
  makeStock('ULTRACEMCO', 'UltraTech Cement Ltd', 50, 100, 11180.0, -0.63),
  makeStock('JSWSTEEL', 'JSW Steel Ltd', 675, 10, 968.2, -1.28),
  makeStock('HINDALCO', 'Hindalco Industries Ltd', 1400, 10, 652.8, -1.04),
  makeStock('INDUSINDBK', 'IndusInd Bank Ltd', 500, 20, 1018.45, -2.12),
  makeStock('TRENT', 'Trent Ltd', 100, 100, 6520.3, 1.48),
  makeStock('BEL', 'Bharat Electronics Ltd', 2850, 5, 294.6, 1.26),
  makeStock('HAL', 'Hindustan Aeronautics Ltd', 150, 50, 4285.9, 0.94),
  makeStock('DLF', 'DLF Ltd', 825, 10, 814.2, -1.41),
  makeStock('ZOMATO', 'Zomato Ltd', 2000, 5, 268.4, 1.85),
  makeStock('JIOFIN', 'Jio Financial Services Ltd', 1650, 5, 324.75, -0.92),
  makeStock('BAJAJ-AUTO', 'Bajaj Auto Ltd', 75, 100, 9120.5, -0.84),
  makeStock('EICHERMOT', 'Eicher Motors Ltd', 175, 50, 4865.2, 0.42),
  makeStock('HEROMOTOCO', 'Hero MotoCorp Ltd', 150, 50, 4712.8, -0.58),
  makeStock('TVSMOTOR', 'TVS Motor Company Ltd', 350, 20, 2486.4, 0.31),
  makeStock('CIPLA', 'Cipla Ltd', 650, 20, 1524.6, 0.56),
  makeStock('DRREDDY', "Dr. Reddy's Laboratories Ltd", 625, 20, 1238.9, 0.39),
  makeStock('DIVISLAB', "Divi's Laboratories Ltd", 100, 50, 5940.0, 1.12),
  makeStock('APOLLOHOSP', 'Apollo Hospitals Enterprise', 125, 100, 6915.4, 0.48),
  makeStock('GRASIM', 'Grasim Industries Ltd', 250, 20, 2614.3, -0.74),
  makeStock('NESTLEIND', 'Nestle India Ltd', 200, 20, 2248.6, -0.45),
  makeStock('TATACONSUM', 'Tata Consumer Products Ltd', 450, 20, 942.8, -0.61),
  makeStock('CHOLAFIN', 'Cholamandalam Investment', 625, 20, 1284.5, -1.32),
  makeStock('SHRIRAMFIN', 'Shriram Finance Ltd', 300, 50, 2918.4, -0.88),
  makeStock('RECLTD', 'REC Ltd', 1000, 10, 514.6, -1.45),
  makeStock('PFC', 'Power Finance Corporation', 1300, 10, 468.2, -1.21),
  makeStock('BANKBARODA', 'Bank of Baroda', 2925, 5, 242.85, -1.16),
  makeStock('PNB', 'Punjab National Bank', 8000, 2.5, 104.6, -1.38),
  makeStock('CANBK', 'Canara Bank', 6750, 2.5, 101.4, -1.19),
  makeStock('VEDL', 'Vedanta Ltd', 1150, 10, 448.75, -0.94),
  makeStock('PERSISTENT', 'Persistent Systems Ltd', 100, 100, 5842.0, 1.35),
  makeStock('COFORGE', 'Coforge Ltd', 75, 100, 8245.5, 1.62),
  makeStock('DIXON', 'Dixon Technologies (India)', 50, 200, 15680.0, 1.94),
  makeStock('POLYCAB', 'Polycab India Ltd', 125, 100, 6785.0, -0.52),
  makeStock('SIEMENS', 'Siemens Ltd', 75, 100, 7140.2, -0.67),
  makeStock('ABB', 'ABB India Ltd', 125, 100, 6985.4, -0.44),
  makeStock('BPCL', 'Bharat Petroleum Corp Ltd', 1800, 5, 298.4, -0.71),
  makeStock('IOC', 'Indian Oil Corporation Ltd', 4875, 2.5, 138.9, -0.82),
  makeStock('GAIL', 'GAIL (India) Ltd', 2250, 5, 198.45, -0.64),
  makeStock('INDIGO', 'InterGlobe Aviation Ltd', 150, 50, 4345.0, 0.77),
  makeStock('IRCTC', 'IRCTC Ltd', 875, 10, 818.6, -0.98),
  makeStock('BSE', 'BSE Ltd', 125, 100, 4620.8, 2.15),
  makeStock('CDSL', 'Central Depository Services', 350, 20, 1648.5, 1.44),
  makeStock('MCX', 'Multi Commodity Exchange', 125, 100, 6340.0, 1.72),
];

export const BUILTIN_FNO_INSTRUMENTS: FnoInstrument[] = [
  ...BUILTIN_FNO_INDICES,
  ...BUILTIN_FNO_STOCKS,
];

const instrumentMap = new Map<string, FnoInstrument>(
  BUILTIN_FNO_INSTRUMENTS.map((inst) => [inst.symbol.toUpperCase(), inst])
);

export function inferStrikeStepFromSpot(spot: number): number {
  if (spot < 200) return 2.5;
  if (spot < 550) return 5;
  if (spot < 1050) return 10;
  if (spot < 2800) return 20;
  if (spot < 6000) return 50;
  return 100;
}

export function getBuiltinInstrument(symbol?: string): FnoInstrument {
  const key = (symbol || 'NIFTY').trim().toUpperCase();
  const found = instrumentMap.get(key);
  if (found) return found;
  return {
    symbol: key,
    name: `${key} F&O`,
    category: 'STOCK',
    lotSize: 65,
    strikeStep: 20,
    spot: 1500,
    prevClose: 1515,
    futPrice: 1505,
    vix: 15.5,
    ivp: 45,
  };
}

export function registerRuntimeInstruments(list: FnoInstrument[]): void {
  for (const inst of list) {
    const key = inst.symbol.trim().toUpperCase();
    if (!key) continue;
    const prev = instrumentMap.get(key);
    instrumentMap.set(key, {
      ...(prev ?? inst),
      ...inst,
      symbol: key,
    });
  }
}

export function parseBackendInstruments(raw: unknown): FnoInstrument[] {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw as Record<string, unknown>;
  const dataObj =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null;

  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(root.instruments)
    ? root.instruments
    : Array.isArray(root.symbols)
    ? root.symbols
    : Array.isArray(root.stocks)
    ? root.stocks
    : Array.isArray(root.data)
    ? root.data
    : dataObj && Array.isArray(dataObj.instruments)
    ? dataObj.instruments
    : dataObj && Array.isArray(dataObj.symbols)
    ? dataObj.symbols
    : [];

  const out: FnoInstrument[] = [];
  for (const item of list) {
    if (typeof item === 'string' && item.trim()) {
      const sym = item.trim().toUpperCase();
      out.push(getBuiltinInstrument(sym));
      continue;
    }
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const rawSym = String(
        obj.symbol ?? obj.trading_symbol ?? obj.ticker ?? obj.underlying ?? ''
      )
        .trim()
        .toUpperCase();
      if (!rawSym) continue;

      const builtin = instrumentMap.get(rawSym);
      const rawCat = String(
        obj.category ?? obj.instrument_type ?? obj.segment ?? ''
      ).toUpperCase();
      const category: InstrumentCategory =
        rawCat.includes('INDEX') || rawCat.includes('IDX')
          ? 'INDEX'
          : rawCat.includes('STOCK') || rawCat.includes('EQ')
          ? 'STOCK'
          : builtin?.category ?? 'STOCK';

      const spotVal = Number(obj.spot ?? obj.ltp ?? obj.last_price ?? builtin?.spot ?? 1500);
      const spot = Number.isFinite(spotVal) && spotVal > 0 ? spotVal : builtin?.spot ?? 1500;
      const prevVal = Number(obj.prevClose ?? obj.prev_close ?? builtin?.prevClose ?? spot);
      const prevClose = Number.isFinite(prevVal) && prevVal > 0 ? prevVal : spot;
      const futVal = Number(obj.futPrice ?? obj.fut_price ?? builtin?.futPrice ?? spot * 1.003);
      const futPrice = Number.isFinite(futVal) && futVal > 0 ? futVal : Number((spot * 1.003).toFixed(2));
      const lotVal = Number(obj.lotSize ?? obj.lot_size ?? builtin?.lotSize ?? 65);
      const lotSize =
        rawSym === 'NIFTY'
          ? 65
          : Number.isFinite(lotVal) && lotVal > 0
          ? Math.round(lotVal)
          : 65;
      const stepVal = Number(obj.strikeStep ?? obj.strike_step ?? builtin?.strikeStep ?? inferStrikeStepFromSpot(spot));
      const strikeStep = Number.isFinite(stepVal) && stepVal > 0 ? stepVal : inferStrikeStepFromSpot(spot);

      out.push({
        symbol: rawSym,
        name: String(obj.name ?? obj.company_name ?? builtin?.name ?? `${rawSym} F&O`),
        category,
        lotSize,
        strikeStep,
        spot: Number(spot.toFixed(2)),
        prevClose: Number(prevClose.toFixed(2)),
        futPrice: Number(futPrice.toFixed(2)),
        vix: builtin?.vix ?? 15.5,
        ivp: builtin?.ivp ?? 45,
      });
    }
  }

  // Deduplicate by symbol preserving order
  const seen = new Set<string>();
  return out.filter((item) => {
    if (seen.has(item.symbol)) return false;
    seen.add(item.symbol);
    return true;
  });
}

export function mergeFnoInstruments(
  baseList: FnoInstrument[],
  incoming: FnoInstrument[]
): FnoInstrument[] {
  if (incoming.length === 0) return baseList;
  const merged = new Map<string, FnoInstrument>();
  for (const item of baseList) {
    merged.set(item.symbol.toUpperCase(), item);
  }
  for (const item of incoming) {
    const key = item.symbol.toUpperCase();
    const prev = merged.get(key);
    merged.set(key, prev ? { ...prev, ...item } : item);
  }
  return Array.from(merged.values());
}
