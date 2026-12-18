import { inputCls, todayISO } from '@/lib/hotels';

type Values = Record<'destination' | 'checkIn' | 'checkOut' | 'guests' | 'minPrice' | 'maxPrice' | 'amenities' | 'sortBy' | 'sortOrder', string>;

/** Plain GET form: the URL is the state, so results are shareable and server-rendered. */
export function SearchForm({ values }: { values: Values }) {
  const label = 'mb-2 block text-base font-semibold text-gray-900';
  const field = `${inputCls} text-gray-900 placeholder:text-gray-500`;
  return (
    <form method="get" action="/hotels/search" className="w-full min-w-0 max-w-[calc(100vw_-_6rem)] space-y-6 rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 shadow-xl shadow-gray-900/10 sm:max-w-full sm:p-7">
      <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 lg:col-span-1">
          <label className={label} htmlFor="destination">Destination</label>
          <input id="destination" name="destination" required minLength={2} defaultValue={values.destination} placeholder="e.g. Cairo" className={field} />
        </div>
        <div className="min-w-0">
          <label className={label} htmlFor="checkIn">Check-in</label>
          <input id="checkIn" name="checkIn" type="date" required min={todayISO()} defaultValue={values.checkIn} className={field} />
        </div>
        <div className="min-w-0">
          <label className={label} htmlFor="checkOut">Check-out</label>
          <input id="checkOut" name="checkOut" type="date" required min={values.checkIn || todayISO()} defaultValue={values.checkOut} className={field} />
        </div>
        <div className="min-w-0">
          <label className={label} htmlFor="guests">Guests</label>
          <input id="guests" name="guests" type="number" min={1} max={20} required defaultValue={values.guests} className={field} />
        </div>
      </div>
      <details className="text-base" open={Boolean(values.minPrice || values.maxPrice || values.amenities)}>
        <summary className="cursor-pointer font-semibold text-blue-800 hover:text-blue-900">Filters and sorting</summary>
        <div className="mt-4 grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="min-w-0">
            <label className={label} htmlFor="minPrice">Min nightly price (EGP)</label>
            <input id="minPrice" name="minPrice" type="number" min={0} step={1} defaultValue={values.minPrice} className={field} />
          </div>
          <div className="min-w-0">
            <label className={label} htmlFor="maxPrice">Max nightly price (EGP)</label>
            <input id="maxPrice" name="maxPrice" type="number" min={0} step={1} defaultValue={values.maxPrice} className={field} />
          </div>
          <div className="min-w-0">
            <label className={label} htmlFor="amenities">Room amenities</label>
            <input id="amenities" name="amenities" placeholder="WiFi, Pool" defaultValue={values.amenities} className={field} />
          </div>
          <div className="min-w-0">
            <label className={label} htmlFor="sortBy">Sort by</label>
            <select id="sortBy" name="sortBy" defaultValue={values.sortBy} className={field}>
              <option value="name">Name</option>
              <option value="price">Price</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className={label} htmlFor="sortOrder">Order</label>
            <select id="sortOrder" name="sortOrder" defaultValue={values.sortOrder} className={field}>
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </select>
          </div>
        </div>
      </details>
      <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-lg bg-amber-400 px-8 text-base font-bold text-gray-950 shadow-sm transition hover:bg-amber-300">Search</button>
    </form>
  );
}
