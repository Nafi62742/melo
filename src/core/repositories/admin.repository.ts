/**
 * Admin authentication repository: verifies logins through `POST /api/admin/login` (checked on the
 * server against `public.admins`), which sets the httpOnly `melo_admin_session` cookie. The flag in
 * `sessionStorage`/`localStorage` is only a hint for drawing the UI quickly; `GET /api/admin/session`
 * decides whether the admin is really signed in.
 */

import { supabaseClient } from './supabase.client';

export const ADMIN_AUTH_CHANGED_EVENT = 'melo-admin-auth-changed';

/** Outcome of an admin sign-in attempt. */
export type AdminLoginResult = 'ok' | 'invalid' | 'unavailable';
const ADMIN_SESSION_KEY = 'melo_admin_authenticated';
// Shown in the admin top bar and blocked from customer sign-up. Not a secret: no admin
// password lives in browser code; `/api/admin/login` checks it on the server.
const DEFAULT_ADMIN_EMAIL = 'melo@gmail.com';

/**
 * AdminRepository — Handles all database (`public.admins`), database health checks,
 * and browser session storage for admin authentication.
 */
export class AdminRepository {
  getDefaultAdminEmail(): string {
    return DEFAULT_ADMIN_EMAIL;
  }

  /** Checks `sessionStorage` and `localStorage` for the admin session flag. */
  isSessionAuthenticated(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return (
        sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true' ||
        localStorage.getItem(ADMIN_SESSION_KEY) === 'true'
      );
    } catch {
      return false;
    }
  }

  /** Persists or clears the admin session flag in browser storage and dispatches `ADMIN_AUTH_CHANGED_EVENT`. */
  setSessionAuthenticated(authenticated: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      if (authenticated) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
        localStorage.setItem(ADMIN_SESSION_KEY, 'true');
      } else {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        localStorage.removeItem(ADMIN_SESSION_KEY);
      }
      window.dispatchEvent(new CustomEvent(ADMIN_AUTH_CHANGED_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  isDatabaseConfigured(): boolean {
    return supabaseClient.isConfigured();
  }

  async checkDatabaseConnection(): Promise<boolean> {
    return supabaseClient.checkConnection();
  }

  /** Asks `POST /api/admin/login` to check the credentials on the server; false on any failure. */
  async verifyCredentials(email: string, password: string): Promise<boolean> {
    return (await this.checkCredentials(email, password)) === 'ok';
  }

  /**
   * Same check, with the reason it failed: 'invalid' (wrong email or password, or a bad request)
   * or 'unavailable' (the server could not check, e.g. no service key, or it can't be reached).
   */
  async checkCredentials(email: string, password: string): Promise<AdminLoginResult> {
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        cache: 'no-store',
      });
      if (res.ok) return 'ok';
      return res.status === 400 || res.status === 401 ? 'invalid' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  /** Asks `GET /api/admin/session` whether the admin cookie is valid; null when the server can't be reached. */
  async fetchServerSession(): Promise<boolean | null> {
    try {
      const res = await fetch('/api/admin/session', { cache: 'no-store' });
      if (res.ok) return true;
      return res.status === 401 ? false : null;
    } catch {
      return null;
    }
  }

  /** Expires the admin cookie through `POST /api/admin/logout`. Errors are ignored. */
  async logoutOnServer(): Promise<void> {
    try {
      await fetch('/api/admin/logout', { method: 'POST', cache: 'no-store' });
    } catch {
      // The cookie expires on its own.
    }
  }
}

export const adminRepository = new AdminRepository();

