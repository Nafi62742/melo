/**
 * Server-side admin sign-in used by `POST /api/admin/login`.
 * Reads `public.admins` with the server key, checks the password with scrypt, and replaces an
 * old plain-text password with a hash after a successful sign-in. Never import from browser code.
 */

import { hashPassword, verifyPassword } from './passwords';
import { isSupabaseServerConfigured, supabaseRequest as request } from './supabase-admin';

interface AdminRow {
  id: string;
  email: string;
  password: string | null;
  role: string | null;
}

/** Result of an admin sign-in attempt. */
export type AdminLoginOutcome =
  | { status: 'ok'; admin: { email: string; role: string } }
  | { status: 'invalid' }
  | { status: 'unauthorized' }
  | { status: 'unavailable' };

const EMAIL_MAX = 200;
const PASSWORD_MAX = 200;

// Fallback sign-in for local development only: it is used when no database is configured
// at all, so the admin panel can be opened offline. With a database, only `public.admins`
// is checked, so changing the password there is enough to retire this one.
const OFFLINE_ADMIN_EMAIL = 'melo@gmail.com';
const OFFLINE_ADMIN_PASSWORD = 'hippo#aurora';

async function findAdminByEmail(email: string): Promise<AdminRow | null> {
  const res = await request(`admins?email=eq.${encodeURIComponent(email)}&select=id,email,password,role&limit=1`);
  if (!res.ok) throw new Error(`Admin lookup failed (${res.status})`);
  const rows = (await res.json()) as AdminRow[];
  return rows[0] ?? null;
}

/** Stores a hash in place of a plain-text password. Best effort: a failure never blocks sign-in. */
async function upgradePassword(id: string, password: string): Promise<void> {
  try {
    await request(`admins?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ password: await hashPassword(password) }),
    });
  } catch {
    // Tried again at the next sign-in.
  }
}

/** Checks admin credentials on the server. The same answer is given for an unknown email and a wrong password. */
export async function loginAdmin(rawEmail: string, rawPassword: string): Promise<AdminLoginOutcome> {
  const email = rawEmail.trim().toLowerCase();
  const password = rawPassword;
  if (!email || !password || email.length > EMAIL_MAX || password.length > PASSWORD_MAX) {
    return { status: 'invalid' };
  }

  if (!isSupabaseServerConfigured()) {
    const ok = email === OFFLINE_ADMIN_EMAIL && password === OFFLINE_ADMIN_PASSWORD;
    return ok ? { status: 'ok', admin: { email, role: 'superadmin' } } : { status: 'unauthorized' };
  }

  let row: AdminRow | null;
  try {
    row = await findAdminByEmail(email);
  } catch {
    return { status: 'unavailable' };
  }
  if (!row) return { status: 'unauthorized' };

  const check = await verifyPassword(password, row.password);
  if (!check.ok) return { status: 'unauthorized' };
  if (check.needsRehash) await upgradePassword(row.id, password);

  return { status: 'ok', admin: { email: row.email, role: row.role || 'admin' } };
}
