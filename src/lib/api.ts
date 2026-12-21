import { API_ORIGIN, firebaseReady } from './config';
import { firebase } from './firebase';
import { apiUrl } from './policy';
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
// Lets the server tell the app from the website (view-once messages open only in the app).
const CLIENT: Record<string, string> = typeof navigator !== 'undefined' && navigator.product === 'ReactNative' ? { 'x-ileotaku-client': 'app' } : {};
export async function api<T>(path: string, body?: unknown, authenticated = true, signal?: AbortSignal, mutationMethod: 'POST' | 'PATCH' | 'DELETE' = 'POST'): Promise<T> {
  const url = apiUrl(path, API_ORIGIN);
  const user = firebaseReady ? firebase().auth.currentUser : null;
  if (authenticated && !user) throw new ApiError(401, 'Sign in to continue.');
  const run = async (refresh = false) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) controller.abort();
    const timeout = setTimeout(abort, 30000);
    try {
      const token = user ? await user.getIdToken(refresh) : null;
      return await fetch(url, { method: body === undefined ? 'GET' : mutationMethod,
        headers: { ...CLIENT, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: controller.signal });
    } finally { clearTimeout(timeout); signal?.removeEventListener('abort', abort); }
  };
  let response = await run();
  // Retry only reads. Mutations are never automatically replayed.
  if (response.status === 401 && user && body === undefined) response = await run(true);
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, result?.message || `Request failed (${response.status}).`);
  if (result === null) throw new Error('The server returned an unreadable response.');
  return result as T;
}

