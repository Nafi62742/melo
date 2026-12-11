/**
 * Admin authentication repository: verifies logins through `POST /api/admin/login` (checked on the
 * server against `public.admins`) and stores the client-side session flag in `sessionStorage` and `localStorage`.
 */

import { supabaseClient } from './supabase.client';

export const ADMIN_AUTH_CHANGED_EVENT = 'melo-admin-auth-changed';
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
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        cache: 'no-store',
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const adminRepository = new AdminRepository();

