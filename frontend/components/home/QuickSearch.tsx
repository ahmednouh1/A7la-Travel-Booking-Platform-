"use client";

import { useState } from "react";
import { cityLabel, type Airport } from "@/lib/flights";

const field = "space-y-1.5 text-left";
const labelCls = "text-xs font-semibold uppercase tracking-wide text-gray-500";
const control =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100";
const submit =
  "inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-5 text-sm font-bold text-gray-950 shadow-sm transition-colors hover:bg-amber-300 lg:w-auto";

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/**
 * Home page quick search. Plain GET forms that open the existing search pages with the same
 * query parameters (flights: from, to, departureDate, adults; hotels: destination, checkIn, checkOut, guests).
 */
export function QuickSearch({ airports }: { airports: Airport[] }) {
  const [tab, setTab] = useState<"flights" | "hotels">("flights");
  const today = new Date().toISOString().slice(0, 10);
  const sorted = [...airports].sort((a, b) =>
    cityLabel(a.cityId).localeCompare(cityLabel(b.cityId)),
  );

  const tabCls = (name: typeof tab) =>
    `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
      tab === name
        ? "bg-gray-900 text-white shadow-sm"
        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
    }`;

  const airportSelect = (
    name: "from" | "to",
    label: string,
    fallback: string,
  ) => (
    <label className={field}>
      <span className={labelCls}>{label}</span>
      {sorted.length ? (
        <select
          name={name}
          defaultValue={name === "from" ? "CAI" : ""}
          required
          className={control}
        >
          <option value="" disabled>
            Choose airport
          </option>
          {sorted.map((a) => (
            <option key={a.iataCode} value={a.iataCode}>
              {cityLabel(a.cityId)} ({a.iataCode})
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          placeholder={fallback}
          required
          maxLength={3}
          className={`${control} uppercase`}
        />
      )}
    </label>
  );

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xl shadow-gray-900/10 sm:p-6">
      <div
        role="tablist"
        aria-label="What do you want to search?"
        className="mb-5 flex gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "flights"}
          onClick={() => setTab("flights")}
          className={tabCls("flights")}
        >
          ✈︎ Flights
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "hotels"}
          onClick={() => setTab("hotels")}
          className={tabCls("hotels")}
        >
          ⌂ Hotels
        </button>
      </div>

      {tab === "flights" ? (
        <form
          action="/flights/search"
          method="get"
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_0.6fr_auto]"
        >
          {airportSelect("from", "From", "CAI")}
          {airportSelect("to", "To", "DXB")}
          <label className={field}>
            <span className={labelCls}>Departure</span>
            <input
              type="date"
              name="departureDate"
              min={today}
              required
              className={control}
            />
          </label>
          <label className={field}>
            <span className={labelCls}>Adults</span>
            <input
              type="number"
              name="adults"
              min={1}
              max={9}
              defaultValue={1}
              required
              className={control}
            />
          </label>
          <button type="submit" className={submit}>
            <SearchIcon /> Search flights
          </button>
        </form>
      ) : (
        <form
          action="/hotels/search"
          method="get"
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_0.6fr_auto]"
        >
          <label className={field}>
            <span className={labelCls}>Destination</span>
            <input
              name="destination"
              placeholder="e.g. Cairo"
              required
              className={control}
            />
          </label>
          <label className={field}>
            <span className={labelCls}>Check-in</span>
            <input
              type="date"
              name="checkIn"
              min={today}
              required
              className={control}
            />
          </label>
          <label className={field}>
            <span className={labelCls}>Check-out</span>
            <input
              type="date"
              name="checkOut"
              min={today}
              required
              className={control}
            />
          </label>
          <label className={field}>
            <span className={labelCls}>Guests</span>
            <input
              type="number"
              name="guests"
              min={1}
              max={20}
              defaultValue={1}
              required
              className={control}
            />
          </label>
          <button type="submit" className={submit}>
            <SearchIcon /> Search hotels
          </button>
        </form>
      )}
    </div>
  );
}
