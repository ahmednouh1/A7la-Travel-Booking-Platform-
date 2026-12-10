import 'server-only';
import { cookies } from 'next/headers';
import { toApiError } from './api-error';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

type Options = Omit<RequestInit, 'body'> & { body?: unknown };

/**
 * Server calls: the browser's cookie is NOT sent automatically here,
 * so we read it from the incoming request and forward it ourselves.
 */
export async function apiServer<T>(path: string, { body, headers, ...init }: Options = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      cookie: (await cookies()).toString(),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

/** Public server calls do not depend on the viewer's cookies. */
export async function apiPublicServer<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}
