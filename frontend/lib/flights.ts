// Shared flight types + helpers (FLT-11, FLT-12, FLT-15, FLT-17)

export const CABIN_CLASSES = ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'] as const;
export type CabinClass = (typeof CABIN_CLASSES)[number];

export type Cabin = { _id?: string; cabinId: string; cabin: CabinClass; price: number; totalSeats: number; availableSeats: number };

export type Flight = {
  _id: string;
  airlineId: string | { _id: string; name: string; code: string };
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  cabins: Cabin[];
  status: 'SCHEDULED' | 'DELAYED' | 'CANCELLED';
  aircraft?: string;
};

export type FlightSearchResult = {
  items: Flight[];
  returnFlights: Flight[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  tripType: 'one-way' | 'round-trip';
};

export type Airport = { iataCode: string; name: string; cityId: string; countryId: string; timeZone: string };

export type BaggagePolicy = { checkedBaggageKg?: number; cabinBaggageKg?: number; extraBaggagePrice?: number };
export type RefundTier = { daysBefore: number; refundPercent: number };
export type CancellationPolicy = { refundable?: boolean; deadlineHours?: number; fee?: number; tiers?: RefundTier[] };

/** Official refund tiers, used as the default in the airline policy form. */
export const DEFAULT_REFUND_TIERS: RefundTier[] = [
  { daysBefore: 7, refundPercent: 100 },
  { daysBefore: 3, refundPercent: 50 },
  { daysBefore: 1, refundPercent: 20 },
];

/** Plain-language refund rule, the same one the backend applies when a traveler cancels. */
export function describeRefund(policy: CancellationPolicy): string[] {
  if (!policy.refundable) return ['Non-refundable: no refund after payment.'];
  const tiers = [...(policy.tiers ?? [])].sort((a, b) => b.daysBefore - a.daysBefore);
  if (tiers.length) {
    const lines = tiers.map((t) => `${t.daysBefore}+ days before departure: ${t.refundPercent}% refund`);
    lines.push(`Less than ${tiers[tiers.length - 1].daysBefore} day(s) before departure: no refund`);
    return lines;
  }
  return [
    `Refundable if cancelled at least ${policy.deadlineHours ?? 0} hours before departure.`,
    `Cancellation fee: ${money(Number(policy.fee ?? 0))}`,
  ];
}

export type Airline = {
  _id: string;
  name: string;
  code: string;
  country?: string;
  description?: string;
  logoUrl?: string;
  baggagePolicy?: BaggagePolicy;
  cancellationPolicy?: CancellationPolicy;
  isActive?: boolean;
};

export function airlineIdOf(flight: Flight): string {
  return typeof flight.airlineId === 'string' ? flight.airlineId : flight.airlineId._id;
}

export function cabinLabel(cabin: string): string {
  return cabin.charAt(0) + cabin.slice(1).toLowerCase().replace('_', ' ');
}

export function cityLabel(cityId: string): string {
  return cityId.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Every price on the platform is in Egyptian pounds. */
export function money(amount: number): string {
  return `EGP ${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

// ---------- Time zones: every time is shown in the LOCAL time of its own airport ----------

/** "08:00" in the airport's time zone */
export function timeAt(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: timeZone || 'UTC' });
}

/** "Tue 15 Dec 2026" in the airport's time zone */
export function dateAt(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: timeZone || 'UTC' });
}

/** Short zone name like "GMT+2" so users know which clock a time is in */
export function zoneName(iso: string, timeZone?: string): string {
  const part = new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || 'UTC', timeZoneName: 'short' })
    .formatToParts(new Date(iso))
    .find((p) => p.type === 'timeZoneName');
  return part?.value ?? 'UTC';
}

export function duration(departureAt: string, arrivalAt: string): string {
  const minutes = Math.round((new Date(arrivalAt).getTime() - new Date(departureAt).getTime()) / 60000);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** Extra calendar days between the departure and arrival LOCAL dates (e.g. +1 = arrives the next day) */
export function dayShift(departureAt: string, depZone: string | undefined, arrivalAt: string, arrZone: string | undefined): number {
  const local = (iso: string, tz?: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: tz || 'UTC' }); // YYYY-MM-DD
  return Math.round((Date.parse(local(arrivalAt, arrZone)) - Date.parse(local(departureAt, depZone))) / 86400000);
}

function offsetMs(date: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - date.getTime();
}

/** "2026-12-15T08:00" typed as the LOCAL time at an airport -> real UTC ISO string for the backend */
export function localInputToUtc(local: string, timeZone: string): string {
  const [datePart, timePart] = local.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - offsetMs(new Date(guess), timeZone);
  utc = guess - offsetMs(new Date(utc), timeZone); // second pass fixes daylight-saving edges
  return new Date(utc).toISOString();
}

/** UTC ISO -> "2026-12-15T08:00" in the airport's zone (value for <input type="datetime-local">) */
export function utcToLocalInput(iso: string, timeZone: string): string {
  const shifted = new Date(new Date(iso).getTime() + offsetMs(new Date(iso), timeZone));
  return shifted.toISOString().slice(0, 16);
}
