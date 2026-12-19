
import 'server-only';
import { cookies } from 'next/headers';
import { toApiError } from './api-error';
import { SERVER_API_URL } from './api-url';

const API_URL = SERVER_API_URL; // absolute backend URL for server-side calls

type Options = Omit<RequestInit, 'body'> & {
  body?: unknown;
};

/**
 * Server calls for authenticated endpoints.
 * Reads the incoming browser cookie and forwards it to the backend.
 */
export async function apiServer<T>(
  path: string,
  { body, headers, ...init }: Options = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      cookie: (await cookies()).toString(),
      ...(body !== undefined && {
        'Content-Type': 'application/json',
      }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    throw await toApiError(response);
  }

  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}

/**
 * Server calls for public endpoints.
 * Does not forward authentication cookies.
 */
export async function apiPublicServer<T>(
  path: string,
  { body, headers, ...init }: Options = {},
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      ...(body !== undefined && {
        'Content-Type': 'application/json',
      }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    throw await toApiError(response);
  }

  return response.status === 204
    ? (undefined as T)
    : ((await response.json()) as T);
}
