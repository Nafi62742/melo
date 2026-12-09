/**
 * Salted PBKDF2-SHA256 hashing with the browser's Web Crypto API.
 * Used only for accounts kept in localStorage when no database is configured (local
 * development). Real accounts are hashed on the server (`src/core/server/passwords.ts`).
 */

const ITERATIONS = 210_000;

const toB64 = (bytes: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256
  );
}

/** Hashes a password with a random 16-byte salt as `pbkdf2$<iterations>$<salt>$<hash>`. */
export async function hashLocalPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(bits)}`;
}

/** Verifies a password against a stored `pbkdf2$...` string using constant-time comparison. */
export async function verifyLocalPassword(password: string, stored: string | undefined): Promise<boolean> {
  const [scheme, iterations, salt, hash] = (stored ?? '').split('$');
  if (scheme !== 'pbkdf2' || !salt || !hash) return false;
  const actual = new Uint8Array(await derive(password, fromB64(salt), Number(iterations)));
  const expected = fromB64(hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}
