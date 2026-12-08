export const CURRENCY_SYMBOL = '₦';
export const CURRENCY_CODE = 'NGN';

export function formatNaira(amount: number | string | undefined | null, decimals = 2): string {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `${CURRENCY_SYMBOL}${safe.toLocaleString('en-NG', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatNairaCompact(amount: number | string | undefined | null): string {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  const hasFraction = Math.abs(safe % 1) > 0.001;
  return formatNaira(safe, hasFraction ? 2 : 0);
}
