/**
 * Currency formatting helpers for Bangladesh Taka (BDT ৳).
 */

/** Rounds and formats an amount as `৳1,23,456` using `en-IN` grouping; defaults invalid inputs to `৳0`. */
export function formatBDT(amount: number | undefined | null): string {
  const val = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
  return `৳${Math.round(val).toLocaleString('en-IN')}`;
}
