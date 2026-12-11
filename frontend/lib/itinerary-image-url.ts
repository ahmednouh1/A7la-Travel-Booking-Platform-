const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export function itineraryImageUrl(path: string) {
  return new URL(path, `${API_URL}/`).toString();
}
