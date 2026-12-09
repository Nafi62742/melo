/**
 * Server-only scrypt password hashing (`scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>`).
 * Uses Node's built-in `node:crypto`; never import from browser code.
 */

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const PREFIX = 'scrypt';

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key)
    );
  });
}

/** Hashes `password` with a random 16-byte salt using scrypt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return [PREFIX, N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

/** Returns true when `stored` is already in the `scrypt$...` hash format. */
export function isPasswordHash(stored: string): boolean {
  return stored.startsWith(`${PREFIX}$`);
}

/** Result of verifying a password against a stored hash or legacy plain-text value. */
export interface PasswordCheck {
  ok: boolean;
  /** True when the stored value is old plain text (or an older cost) and should be re-hashed. */
  needsRehash: boolean;
}

/** Constant-time check against a scrypt hash or legacy plain-text password; sets `needsRehash` when upgradeable. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<PasswordCheck> {
  if (!stored) return { ok: false, needsRehash: false };

  if (isPasswordHash(stored)) {
    const [, n, r, p, saltB64, keyB64] = stored.split('$');
    const expected = Buffer.from(keyB64 ?? '', 'base64');
    if (!saltB64 || expected.length !== KEY_LENGTH) return { ok: false, needsRehash: false };
    const actual = await derive(password, Buffer.from(saltB64, 'base64'), Number(n), Number(r), Number(p));
    const ok = timingSafeEqual(actual, expected);
    return { ok, needsRehash: ok && (Number(n) !== N || Number(r) !== R || Number(p) !== P) };
  }

  // Accounts created before hashing store the password as plain text. Compare it in
  // constant time; on a match the caller replaces it with a hash straight away.
  const a = Buffer.from(password);
  const b = Buffer.from(stored);
  const ok = a.length === b.length && timingSafeEqual(a, b);
  return { ok, needsRehash: ok };
}
