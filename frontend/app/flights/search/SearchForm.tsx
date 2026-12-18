"use client";

import { useState } from "react";
import Form from "next/form";
import {
  CABIN_CLASSES,
  cabinLabel,
  cityLabel,
  type Airport,
} from "@/lib/flights";
import { inputClass } from "@/components/FormField";

type Props = {
  airports: Airport[];
  values: Record<string, string | undefined>;
};

/** GET form: the search lives in the URL, so results can be shared, bookmarked and paginated. */
export function SearchForm({ airports, values }: Props) {
  const [tripType, setTripType] = useState(
    values.tripType === "round-trip" ? "round-trip" : "one-way",
  );
  const sorted = [...airports].sort((a, b) => a.cityId.localeCompare(b.cityId));
  const today = new Date().toISOString().slice(0, 10);

  const airportSelect = (name: "from" | "to", label: string) => (
    <label className="block space-y-1.5 text-sm">
      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </span>
      <select
        name={name}
        defaultValue={values[name]?.toUpperCase() ?? ""}
        required
        className={inputClass}
      >
        <option value="" disabled>
          Choose airport
        </option>
        {sorted.map((a) => (
          <option key={a.iataCode} value={a.iataCode}>
            {cityLabel(a.cityId)} ({a.iataCode}) – {a.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Form
      action="/flights/search"
      className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-xl shadow-gray-900/10 sm:p-6"
    >
      <fieldset className="inline-flex rounded-full bg-gray-100 p-1 text-sm">
        <legend className="sr-only">Trip type</legend>
        {(["one-way", "round-trip"] as const).map((t) => (
          <label
            key={t}
            className={`cursor-pointer rounded-full px-4 py-1.5 font-medium transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-500 ${tripType === t ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
          >
            <input
              type="radio"
              name="tripType"
              value={t}
              checked={tripType === t}
              onChange={() => setTripType(t)}
              className="sr-only"
            />
            {t === "one-way" ? "One way" : "Round trip"}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {airportSelect("from", "From")}
        {airportSelect("to", "To")}
        <label className="block space-y-1.5 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Departure
          </span>
          <input
            type="date"
            name="departureDate"
            min={today}
            defaultValue={values.departureDate}
            required
            className={inputClass}
          />
        </label>
        {tripType === "round-trip" && (
          <label className="block space-y-1.5 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Return
            </span>
            <input
              type="date"
              name="returnDate"
              min={today}
              defaultValue={values.returnDate}
              required
              className={inputClass}
            />
          </label>
        )}
      </div>

      <div className="grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(3,minmax(0,0.9fr))_repeat(3,minmax(0,1.1fr))_auto]">
        {(
          [
            ["adults", "Adults", 1],
            ["children", "Children (2-11)", 0],
            ["infants", "Infants (<2)", 0],
          ] as const
        ).map(([name, label, min]) => (
          <label key={name} className="block space-y-1.5 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              {label}
            </span>
            <input
              type="number"
              name={name}
              min={min}
              max={9}
              defaultValue={values[name] ?? String(min)}
              className={inputClass}
            />
          </label>
        ))}
        <label className="block space-y-1.5 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Cabin
          </span>
          <select
            name="cabin"
            defaultValue={values.cabin ?? ""}
            className={inputClass}
          >
            <option value="">Any cabin</option>
            {CABIN_CLASSES.map((c) => (
              <option key={c} value={c}>
                {cabinLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Max price (EGP)
          </span>
          <input
            type="number"
            name="maxPrice"
            min={0}
            defaultValue={values.maxPrice}
            placeholder="Any"
            className={inputClass}
          />
        </label>
        <label className="block space-y-1.5 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Sort by
          </span>
          <select
            name="sort"
            defaultValue={values.sort ?? "departureAt"}
            className={inputClass}
          >
            <option value="departureAt">Departure time</option>
            <option value="arrivalAt">Arrival time</option>
            <option value="flightNumber">Flight number</option>
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex min-h-[2.625rem] items-center justify-center gap-2 rounded-lg bg-amber-400 px-6 text-sm font-bold text-gray-950 shadow-sm transition hover:bg-amber-300 sm:col-span-3 lg:col-span-1"
        >
          <svg
            viewBox="0 0 20 20"
            className="h-4 w-4"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z"
              clipRule="evenodd"
            />
          </svg>
          Search flights
        </button>
      </div>
    </Form>
  );
}
