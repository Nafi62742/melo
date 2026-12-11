/**
 * Order numbers are shown to customers and read out over the phone, and the database
 * requires them to be unique (`orders."orderNumber" UNIQUE`).
 *
 * Format: `MELO-YYMMDD-XXXXX`, e.g. `MELO-261206-K7Q4M`.
 * - The date part keeps numbers short, sortable and easy to talk about.
 * - The suffix is 5 random characters from an alphabet without look-alikes
 *   (no 0/O, 1/I/L), giving about 20.5 million combinations per day.
 *
 * The old format (`MELO-` + last 6 digits of the timestamp) repeated every ~16.7 minutes,
 * so two orders could get the same number; the second one then failed the database's
 * unique check and only existed in the customer's browser.
 */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const SUFFIX_LENGTH = 5;

function randomIndex(max: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}

/** Generates a unique-ish human-readable order number (`MELO-YYMMDD-XXXXX`) using Web Crypto when available. */
export function generateOrderNumber(now: Date = new Date()): string {
  const yy = String(now.getFullYear() % 100).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  let suffix = '';
  for (let i = 0; i < SUFFIX_LENGTH; i++) {
    suffix += ALPHABET[randomIndex(ALPHABET.length)];
  }
  return `MELO-${yy}${mm}${dd}-${suffix}`;
}

/** Matches numbers produced by `generateOrderNumber`. Older `MELO-123456` numbers do not match. */
export const ORDER_NUMBER_PATTERN = /^MELO-\d{6}-[2-9A-HJKMNP-Z]{5}$/;
