export function formatINR(value: number, decimals = 0): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${value < 0 ? '-' : ''}₹${formatted}`;
}

export function formatSignedINR(value: number, decimals = 0): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (value > 0) return `+₹${formatted}`;
  if (value < 0) return `-₹${formatted}`;
  return `₹${formatted}`;
}

export function formatNiftyPrice(value: number, decimals = 2): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatOI(oi: number, unit: 'LAKHS' | 'CONTRACTS'): string {
  if (unit === 'CONTRACTS') {
    return oi.toLocaleString('en-IN');
  }
  const lakhs = oi / 100000;
  return `${lakhs.toFixed(2)}L`;
}

export function formatOIChange(oiChange: number, unit: 'LAKHS' | 'CONTRACTS'): string {
  const sign = oiChange > 0 ? '+' : oiChange < 0 ? '-' : '';
  const abs = Math.abs(oiChange);
  if (unit === 'CONTRACTS') {
    return `${sign}${abs.toLocaleString('en-IN')}`;
  }
  const lakhs = abs / 100000;
  return `${sign}${lakhs.toFixed(2)}L`;
}
