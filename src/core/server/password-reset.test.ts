import { createResetToken, readResetToken, tokenMatchesPassword, RESET_LINK_MINUTES } from './password-reset';

describe('password-reset tokens', () => {
  const now = Date.UTC(2026, 11, 16, 10, 0, 0);
  const hash = 'scrypt$16384$8$1$salt$hash';

  it('reads back a fresh token for the same password', () => {
    const token = createResetToken('cust-1', hash, now) as string;
    const payload = readResetToken(token, now + 60_000);
    expect(payload?.sub).toBe('cust-1');
    expect(payload && tokenMatchesPassword(payload, hash)).toBe(true);
  });

  it('expires after the link lifetime', () => {
    const token = createResetToken('cust-1', hash, now) as string;
    expect(readResetToken(token, now + RESET_LINK_MINUTES * 60_000 + 1000)).toBeNull();
  });

  it('stops working once the password has changed', () => {
    const payload = readResetToken(createResetToken('cust-1', hash, now) as string, now);
    expect(payload && tokenMatchesPassword(payload, 'scrypt$16384$8$1$salt$other')).toBe(false);
  });

  it('rejects an edited token', () => {
    const token = createResetToken('cust-1', hash, now) as string;
    const [body, sig] = token.split('.');
    const edited = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), sub: 'cust-2' }),
    ).toString('base64url');
    expect(readResetToken(`${edited}.${sig}`, now)).toBeNull();
    expect(readResetToken('garbage', now)).toBeNull();
    expect(readResetToken('', now)).toBeNull();
  });

  it('cannot be used as a session cookie, and a session token cannot be used as a reset link', async () => {
    const { createSessionToken, verifySessionToken } = await import('./session');
    const reset = createResetToken('cust-1', hash, now) as string;
    expect(verifySessionToken(reset, 'customer', now)).toBeNull();
    const session = createSessionToken('customer', 'cust-1', now) as string;
    expect(readResetToken(session, now)).toBeNull();
  });
});
