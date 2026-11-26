export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Turns a failed fetch Response into an ApiError, using the backend's `message` field. */
export async function toApiError(response: Response): Promise<ApiError> {
  const data = await response.json().catch(() => null);
  const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
  return new ApiError(response.status, message ?? response.statusText);
}
