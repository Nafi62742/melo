/**
 * Customer "forgot password", for `/api/customer/password/forgot` and `/password/reset`.
 *
 * The emailed link carries a signed token instead of a row in the database:
 * `<base64url JSON {sub, exp, pw}>.<HMAC>`, signed with a key derived from the session secret.
 * `pw` is a short fingerprint of the password hash at the time the link was made, so the link
 * stops working as soon as the password changes: it can be used once, and an older link dies
 * when a newer one is used. Links expire after `RESET_LINK_MINUTES`. Server-only.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { CustomerProfile } from '@/core/models/customer.model';
import { EN } from '@/core/i18n/en';
import { BN } from '@/core/i18n/bn';
import { generatePasswordResetEmail } from '@/core/emails/password-reset-template';
import {
  PASSWORD_RESET_MINUTES,
  normalizeBdPhone,
  normalizeEmail,
  validateNewPassword,
} from '@/core/utils/customer-validation.util';
import { SITE_URL } from '@/core/utils/site.util';
import { hashPassword } from './passwords';
import {
  findCustomerByEmail,
  findCustomerById,
  findCustomerByPhone,
  isCustomerStoreConfigured,
  toProfile,
  updateCustomer,
} from './customer-store';
import { isMailConfigured, sendMail } from './mailer';
import { purposeKey } from './session';
import { isLocalDevelopment } from './supabase-admin';

export const RESET_LINK_MINUTES = PASSWORD_RESET_MINUTES;
/** One reset email per account per minute (per server instance), so the form can't flood an inbox. */
const RESEND_AFTER_MS = 60_000;
const lastSentAt = new Map<string, number>();

interface ResetPayload {
  sub: string;
  exp: number;
  pw: string;
}

const KEY_PURPOSE = 'customer-password-reset-v1';
const mac = (data: string, key: string) => createHmac('sha256', key).update(data).digest('base64url');
/** Short, non-reversible fingerprint of the stored password hash. */
const fingerprint = (passwordHash: string | null, key: string) => mac(`pw:${passwordHash ?? ''}`, key).slice(0, 22);

/** Makes a reset token for a customer row; null when no signing secret is set. */
export function createResetToken(customerId: string, passwordHash: string | null, now = Date.now()): string | null {
  const key = purposeKey(KEY_PURPOSE);
  if (!key) return null;
  const payload: ResetPayload = {
    sub: customerId,
    exp: Math.floor(now / 1000) + RESET_LINK_MINUTES * 60,
    pw: fingerprint(passwordHash, key),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${mac(body, key)}`;
}

/** Checks the signature and expiry; the password fingerprint is checked against the row later. */
export function readResetToken(token: string, now = Date.now()): ResetPayload | null {
  const key = purposeKey(KEY_PURPOSE);
  if (!key || !token || token.length > 1024) return null;
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, key));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<ResetPayload>;
    if (typeof p.sub !== 'string' || !p.sub || typeof p.pw !== 'string') return null;
    if (typeof p.exp !== 'number' || p.exp * 1000 <= now) return null;
    return { sub: p.sub, exp: p.exp, pw: p.pw };
  } catch {
    return null;
  }
}

/** True when the token was made for this exact stored password hash. */
export function tokenMatchesPassword(payload: ResetPayload, passwordHash: string | null): boolean {
  const key = purposeKey(KEY_PURPOSE);
  if (!key) return false;
  const expected = Buffer.from(fingerprint(passwordHash, key));
  const given = Buffer.from(payload.pw);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type ForgotOutcome =
  /** Always the answer for a known or unknown account, so the form can't be used to find accounts. */
  | { status: 'sent'; devLink?: string }
  | { status: 'offline' }
  | { status: 'unavailable' }
  | { status: 'too_soon' };

/**
 * Emails a reset link to the account matching `identifier` (email or mobile number), when it has
 * an email address and a password. Answers `sent` whether or not an account matched.
 * In local development without email settings, the link is returned as `devLink` instead.
 */
export async function requestPasswordReset(identifier: string, language: 'en' | 'bn'): Promise<ForgotOutcome> {
  if (!isCustomerStoreConfigured()) return { status: 'offline' };
  const mailReady = isMailConfigured();
  const devMode = !mailReady && isLocalDevelopment();
  if (!mailReady && !devMode) return { status: 'unavailable' };

  const id = identifier.trim();
  const email = id.includes('@') ? normalizeEmail(id) : null;
  const phone = email ? null : normalizeBdPhone(id);
  if (!email && !phone) return { status: 'sent' };

  const row = email ? await findCustomerByEmail(email) : await findCustomerByPhone(phone as string);
  // Guest rows (no password) and accounts without an email get the same answer.
  if (!row || !row.password || !row.email) return { status: 'sent' };

  const now = Date.now();
  const last = lastSentAt.get(row.id);
  if (last && now - last < RESEND_AFTER_MS) return { status: 'too_soon' };

  const token = createResetToken(row.id, row.password, now);
  if (!token) return { status: 'unavailable' };
  const link = `${devMode ? 'http://localhost:3000' : SITE_URL}/account/reset-password?token=${encodeURIComponent(token)}`;
  lastSentAt.set(row.id, now);

  if (devMode) {
    console.info(`[password-reset] Email is not set up; reset link for ${row.email}: ${link}`);
    return { status: 'sent', devLink: link };
  }

  const message = generatePasswordResetEmail(language === 'bn' ? BN : EN, {
    name: row.full_name,
    link,
    minutes: RESET_LINK_MINUTES,
  });
  try {
    await sendMail({ fromName: 'MELO', to: row.email, ...message });
  } catch (error) {
    lastSentAt.delete(row.id);
    throw error;
  }
  return { status: 'sent' };
}

export type ResetOutcome =
  | { status: 'ok'; customer: CustomerProfile }
  | { status: 'invalid_password'; error: string }
  | { status: 'invalid_link' };

/** Sets a new password when the token is valid, unexpired and made for the current password. */
export async function resetPassword(token: string, newPassword: string): Promise<ResetOutcome> {
  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { status: 'invalid_password', error: passwordError };

  const payload = readResetToken(token);
  if (!payload || !isCustomerStoreConfigured()) return { status: 'invalid_link' };
  const row = await findCustomerById(payload.sub);
  if (!row || !row.password || !tokenMatchesPassword(payload, row.password)) return { status: 'invalid_link' };

  const updated = await updateCustomer(row.id, { password: await hashPassword(newPassword) });
  lastSentAt.delete(row.id);
  return { status: 'ok', customer: toProfile(updated) };
}

/** English message for an outcome, shown by the browser through `localizeMessage`. */
export const RESET_MESSAGES = {
  invalidLink: EN.messages.resetLinkInvalid,
  unavailable: EN.messages.resetUnavailable,
  tooSoon: EN.messages.resetTooSoon,
};
