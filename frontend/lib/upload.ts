import { toApiError } from './api-error';
import { PUBLIC_API_URL } from './api-url';

const API_URL = PUBLIC_API_URL; // uploads are sent from the browser

/**
 * Sends one file as multipart/form-data (field name "file", like the backend's FileInterceptor('file')).
 * apiClient() always sends JSON, so file uploads need this small helper.
 * credentials: 'include' sends the httpOnly login cookie, exactly like apiClient().
 */
export async function uploadFile<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  // No Content-Type header: the browser sets multipart/form-data with the correct boundary itself.
  const response = await fetch(`${API_URL}${path}`, { method: 'POST', credentials: 'include', body: form });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}