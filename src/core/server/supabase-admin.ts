/**
 * Server-only PostgREST client shared by `src/core/server/*`.
 * Uses `SUPABASE_SERVICE_ROLE_KEY` (which bypasses row level security), falling back to the
 * public key until the lock-down SQL has run. Never import this from browser code.
 */

interface SupabaseServerConfig {
  url: string;
  key: string;
}

function config(): SupabaseServerConfig | null {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  // Once a table is locked, only the service-role key can read it. The public key then gets
  // no rows back (or a permission error), which never signs anybody in.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  return url && key ? { url, key } : null;
}

/**
 * True outside a production build (`npm run dev`, tests). Offline sign-in fallbacks are only
 * allowed here, so the deployed site never accepts them when its database is down.
 */
export const isLocalDevelopment = (): boolean => process.env.NODE_ENV !== 'production';

/** How long one Supabase request may take before it counts as unreachable. */
const REQUEST_TIMEOUT_MS = 8000;

/** True when a Supabase URL and a server or public key are set. */
export const isSupabaseServerConfigured = (): boolean => config() !== null;

/** `fetch` against `/rest/v1/<path>` with the server key; throws when Supabase is not configured. */
export async function supabaseRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const cfg = config();
  if (!cfg) throw new Error('Supabase is not configured');
  return fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    // Without a time limit a request to an unreachable host can hang for minutes
    signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      Prefer: 'return=representation',
      ...init.headers,
    },
  });
}
