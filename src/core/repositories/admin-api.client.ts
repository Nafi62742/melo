/**
 * Browser helper for the `/api/admin/*` data routes. The admin session cookie is sent
 * automatically (same origin), so the server decides whether the change is allowed.
 */

/** Response of an admin data route: `ok`, the HTTP status, and the route's `data` when it sent any. */
export interface AdminApiResponse<T> {
  ok: boolean;
  status: number;
  data?: T;
}

/** Calls an admin data route with a JSON body. Never throws: a network error gives `{ ok: false, status: 0 }`. */
export async function adminApi<T = unknown>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<AdminApiResponse<T>> {
  try {
    const res = await fetch(path, {
      method,
      cache: 'no-store',
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: T };
    return { ok: res.ok, status: res.status, data: json.data };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** `/api/admin/<collection>/<id>` with the id safely encoded. */
export const adminPath = (collection: string, id: string, suffix = ''): string =>
  `/api/admin/${collection}/${encodeURIComponent(id)}${suffix}`;
