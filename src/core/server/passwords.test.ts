/** Unit tests for server-side scrypt password hashing and verification. */

import { hashPassword, isPasswordHash, verifyPassword } from './passwords';

describe('server password hashing', () => {
  it('hashes with a random salt and never stores the password itself', async () => {
    const a = await hashPassword('melo1234');
    const b = await hashPassword('melo1234');
    expect(isPasswordHash(a)).toBe(true);
    expect(a).not.toContain('melo1234');
    expect(a).not.toBe(b);
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hashPassword('secret123');
    expect(await verifyPassword('secret123', stored)).toEqual({ ok: true, needsRehash: false });
    expect((await verifyPassword('secret124', stored)).ok).toBe(false);
  });

  it('accepts an old plain-text password once and asks for it to be re-hashed', async () => {
    expect(await verifyPassword('melo1234', 'melo1234')).toEqual({ ok: true, needsRehash: true });
    expect(await verifyPassword('melo123', 'melo1234')).toEqual({ ok: false, needsRehash: false });
  });

  it('rejects accounts without a password', async () => {
    expect((await verifyPassword('anything', null)).ok).toBe(false);
    expect((await verifyPassword('', '')).ok).toBe(false);
  });
});
