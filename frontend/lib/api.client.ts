import { PUBLIC_API_URL } from './api-url';
﻿import { toApiError } from './api-error';

const API_URL = PUBLIC_API_URL; // '/api' when deployed (same-origin proxy)

type Options = Omit<RequestInit, 'body'> & { body?: unknown };

/** Browser calls: `credentials: 'include'` sends the httpOnly cookie automatically. */
export async function apiClient<T>(path: string, { body, headers, ...init }: Options = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(body !== undefined && !isFormData && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });
  if (!response.ok) throw await toApiError(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

/** Download an authenticated binary response without trying to parse it as JSON. */
export async function apiDownload(path: string): Promise<Blob> {
  const response = await fetch(`${API_URL}${path}`, { credentials: 'include' });
  if (!response.ok) throw await toApiError(response);
  return response.blob();
}
