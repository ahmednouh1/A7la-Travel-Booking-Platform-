import 'server-only';
import { apiServer } from './api.server';
import type { Airline, Airport } from './flights';

/** All airports from the reference data (small list), keyed by IATA code. */
export async function getAirports(): Promise<Map<string, Airport>> {
  const data = await apiServer<{ items: Airport[] }>('/airports?page=1&limit=100');
  return new Map(data.items.map((a) => [a.iataCode, a]));
}

/** Airline names for a list of ids (search results only carry the id). Missing airlines are skipped. */
export async function getAirlines(ids: string[]): Promise<Map<string, Airline>> {
  const unique = [...new Set(ids)];
  const airlines = await Promise.all(unique.map((id) => apiServer<Airline>(`/airlines/${id}`).catch(() => null)));
  return new Map(airlines.filter((a): a is Airline => a !== null).map((a) => [String(a._id), a]));
}
