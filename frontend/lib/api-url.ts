/**
 * Where the backend API is.
 *
 * Local development (default): the browser and the Next.js server both call http://localhost:3001/api.
 *
 * Deployed: set NEXT_PUBLIC_API_URL=/api and API_URL=https://<backend host>/api.
 * The browser then calls /api on the website's own address and next.config.ts forwards it to the backend,
 * so the httpOnly login cookie belongs to the website's domain (needed by the server pages and proxy.ts).
 * The Next.js server cannot call a relative URL, so it uses API_URL directly.
 */
const LOCAL_API = 'http://localhost:3001/api';

/** API address the browser uses (client fetches, download links, image URLs). */
export const PUBLIC_API_URL = (process.env.NEXT_PUBLIC_API_URL ?? LOCAL_API).replace(/\/+$/, '');

/** API address the Next.js server uses. Must be absolute. */
export const SERVER_API_URL = (process.env.API_URL ?? (PUBLIC_API_URL.startsWith('/') ? LOCAL_API : PUBLIC_API_URL)).replace(/\/+$/, '');

/** The right base for a fetch in the current runtime (server render or browser). */
export function apiBase(): string {
  return typeof window === 'undefined' ? SERVER_API_URL : PUBLIC_API_URL;
}

/**
 * Turns a stored file path such as "/api/uploads/x.jpg" into a URL the browser can load.
 * Absolute URLs are kept. With a relative PUBLIC_API_URL ("/api") the path is already on the website's own address.
 */
export function browserFileUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (/^https?:\/\//i.test(PUBLIC_API_URL)) return new URL(path, `${PUBLIC_API_URL}/`).toString();
  return path.startsWith('/') ? path : `${PUBLIC_API_URL}/${path}`;
}
