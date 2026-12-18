import Link from 'next/link';
import { cabinLabel, cityLabel, dayShift, duration, money, timeAt, dateAt, type Airport, type Flight } from '@/lib/flights';

type Props = {
  flight: Flight;
  airlineName?: string;
  airports: Map<string, Airport>;
  /** passengers searched for, so the price shown is the total */
  passengers?: number;
};

/**
 * One flight result (FLT-11 / FLT-15). Times are in each airport's LOCAL time.
 * Reused by the itinerary flight search (Ahmed Hany).
 */
export function FlightCard({ flight, airlineName, airports, passengers = 1 }: Props) {
  const from = airports.get(flight.departureAirportCode);
  const to = airports.get(flight.arrivalAirportCode);
  const shift = dayShift(flight.departureAt, from?.timeZone, flight.arrivalAt, to?.timeZone);
  const cheapest = flight.cabins.length ? Math.min(...flight.cabins.map((c) => c.price)) : null;
  const seatsLeft = Math.max(0, ...flight.cabins.map((c) => c.availableSeats));

  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg sm:flex-row sm:items-center">
      <div className="w-full sm:w-40">
        <p className="font-medium">{airlineName ?? 'Airline'}</p>
        <p className="text-xs text-gray-500">
          {flight.flightNumber}
          {flight.aircraft ? ` · ${flight.aircraft}` : ''}
        </p>
        {flight.status === 'DELAYED' && <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 text-xs text-amber-800">Delayed</span>}
      </div>

      <div className="flex flex-1 items-center gap-3">
        <div className="text-center">
          <p className="text-lg font-semibold">{timeAt(flight.departureAt, from?.timeZone)}</p>
          <p className="text-xs text-gray-500" title={from?.name}>
            {flight.departureAirportCode} · {from ? cityLabel(from.cityId) : ''}
          </p>
        </div>
        <div className="flex-1 text-center text-xs text-gray-500">
          <p>{duration(flight.departureAt, flight.arrivalAt)}</p>
          <div className="my-1 border-t" />
          <p>Direct</p>
        </div>
        <div className="text-center">
          <p className="text-lg font-semibold">
            {timeAt(flight.arrivalAt, to?.timeZone)}
            {shift > 0 && <sup className="ml-0.5 text-xs text-red-600">+{shift}</sup>}
          </p>
          <p className="text-xs text-gray-500" title={to?.name}>
            {flight.arrivalAirportCode} · {to ? cityLabel(to.cityId) : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:w-56 sm:flex-col sm:items-end">
        <div className="text-right">
          {cheapest !== null && (
            <>
              <p className="text-xs text-gray-500">from</p>
              <p className="text-xl font-semibold">{money(cheapest * passengers)}</p>
              <p className="text-xs text-gray-500">
                {passengers > 1 ? `${passengers} passengers · ` : ''}
                {flight.cabins.map((c) => cabinLabel(c.cabin)).join(', ')}
              </p>
              {seatsLeft <= 5 && <p className="text-xs text-red-600">Only {seatsLeft} seat{seatsLeft === 1 ? '' : 's'} left</p>}
            </>
          )}
        </div>
        <Link href={`/flights/${flight._id}`} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          View flight
        </Link>
      </div>
      <p className="sr-only">Departs {dateAt(flight.departureAt, from?.timeZone)}</p>
    </article>
  );
}
