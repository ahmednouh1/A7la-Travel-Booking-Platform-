import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { getSession } from "@/lib/session";
import { apiPublicServer } from "@/lib/api.server";
import type { Airport } from "@/lib/flights";
import { HeroArt } from "@/components/home/HeroArt";
import { QuickSearch } from "@/components/home/QuickSearch";
import { Landmark } from "@/components/home/Landmarks";

export const metadata: Metadata = {
  title: "Home",
  description:
    "Plan itineraries, book flights and hotels, and share your trips.",
};

/** Same fallback as the Navbar: if the backend is down, treat the visitor as a guest. */
async function safeSession() {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

function Icon({
  children,
  className = "h-6 w-6",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const FEATURES: {
  href: string;
  title: string;
  text: string;
  tint: string;
  icon: ReactNode;
}[] = [
  {
    href: "/flights/search",
    title: "Flights",
    text: "One-way and round-trip search, cabins, seat selection and e-tickets.",
    tint: "bg-blue-50 text-blue-700 ring-blue-100",
    icon: (
      <Icon>
        <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
      </Icon>
    ),
  },
  {
    href: "/hotels/search",
    title: "Hotels",
    text: "Live room availability, several rooms in one booking, and real guest reviews.",
    tint: "bg-amber-50 text-amber-700 ring-amber-100",
    icon: (
      <Icon>
        <path d="M3 21h18M6 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M9 8h2M9 12h2M9 16h2M13 8h1M13 12h1M13 16h1" />
      </Icon>
    ),
  },
  {
    href: "/itineraries/public",
    title: "Itineraries",
    text: "Day-by-day plans with a budget in your currency. Clone a trip you like.",
    tint: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    icon: (
      <Icon>
        <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
        <path d="M9 4v14M15 6v14" />
      </Icon>
    ),
  },
  {
    href: "/blog",
    title: "Travel blog",
    text: "Stories and tips from other travelers, with their itineraries attached.",
    tint: "bg-violet-50 text-violet-700 ring-violet-100",
    icon: (
      <Icon>
        <path d="M4 4h12l4 4v12H4z" />
        <path d="M16 4v4h4M8 12h8M8 16h8" />
      </Icon>
    ),
  },
];

/** Routes that exist in the platform's flight network, shown as inspiration. */
const ROUTES: {
  to: "DXB" | "LXR" | "CDG" | "LHR";
  city: string;
  country: string;
  flag: string;
  note: string;
}[] = [
  {
    to: "DXB",
    city: "Dubai",
    country: "United Arab Emirates",
    flag: "🇦🇪",
    note: "Skyline, souks and desert safaris",
  },
  {
    to: "LXR",
    city: "Luxor",
    country: "Egypt",
    flag: "🇪🇬",
    note: "The world's greatest open-air museum",
  },
  {
    to: "CDG",
    city: "Paris",
    country: "France",
    flag: "🇫🇷",
    note: "Museums, cafés and the Seine",
  },
  {
    to: "LHR",
    city: "London",
    country: "United Kingdom",
    flag: "🇬🇧",
    note: "Royal parks and West End nights",
  },
];

const STEPS = [
  {
    title: "Search",
    text: "Compare flights and hotels for your dates, with every price in EGP.",
  },
  {
    title: "Book and pay",
    text: "Hold your seats or rooms for 10 minutes, accept the policies and pay securely by card.",
  },
  {
    title: "Plan and share",
    text: "Attach your bookings to a day-by-day itinerary, then share it or write about it.",
  },
];

/** Airports for the quick search; inside <Suspense> so the rest of the page renders at once. */
async function QuickSearchWithAirports() {
  let airports: Airport[] = [];
  try {
    airports = (
      await apiPublicServer<{ items: Airport[] }>("/airports?page=1&limit=100")
    ).items;
  } catch {
    // the form falls back to typing the airport code
  }
  return <QuickSearch airports={airports} />;
}

/** Only guests see the "Create an account" band (the only part that reads the session). */
async function GuestCta() {
  const user = await safeSession();
  if (user) return null;

  return (
    <section className="relative overflow-hidden rounded-3xl bg-gray-950 px-6 py-12 text-center text-white sm:px-12">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-400/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-blue-500/30 blur-3xl"
        aria-hidden="true"
      />
      <h2 className="relative text-3xl font-bold tracking-tight">
        Ready for your next trip?
      </h2>
      <p className="relative mx-auto mt-3 max-w-xl text-gray-300">
        Create a free account to book flights and hotels, build itineraries and
        share your stories.
      </p>
      <div className="relative mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/register"
          className="rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-gray-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300"
        >
          Create an account
        </Link>
        <Link
          href="/itineraries/public"
          className="rounded-xl border border-white/25 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
        >
          Explore trips
        </Link>
      </div>
    </section>
  );
}

// Home: static except the quick-search airports and the guest band, each streamed inside <Suspense>.
export default function HomePage() {
  return (
    <div className="space-y-20 pb-8">
      {/* full-width hero: breaks out of the centered page column */}
      <section className="relative -mt-8 ml-[calc(50%-50vw)] w-screen overflow-hidden">
        <div className="relative min-h-[540px] sm:min-h-[580px]">
          <HeroArt />
          <div className="relative mx-auto max-w-6xl px-4 pb-40 pt-16 sm:pt-24">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-amber-200 backdrop-blur">
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-300"
                aria-hidden="true"
              />{" "}
              Egypt &amp; beyond
            </p>
            <h1 className="mt-5 max-w-2xl text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
              Plan it. Book it.{" "}
              <span className="text-amber-300">Share it.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base text-blue-100 sm:text-lg">
              Flights, hotels, day-by-day itineraries and a budget that adds up,
              all in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/flights/search"
                className="rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-gray-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-300"
              >
                Search flights
              </Link>
              <Link
                href="/hotels/search"
                className="rounded-xl border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                Search hotels
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* quick search overlapping the bottom of the hero */}
      <section aria-label="Quick search" className="relative z-10 !-mt-28">
        <Suspense
          fallback={
            <div className="h-[164px] rounded-2xl border border-gray-200 bg-white shadow-xl shadow-gray-900/10" />
          }
        >
          <QuickSearchWithAirports />
        </Suspense>
      </section>

      <section aria-labelledby="features-heading" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
              All in one place
            </p>
            <h2
              id="features-heading"
              className="mt-1 text-3xl font-bold tracking-tight"
            >
              Everything for your trip
            </h2>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <Link
              key={feature.href}
              href={feature.href}
              className="group rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-gray-300 hover:shadow-lg"
            >
              <span
                className={`inline-flex rounded-xl p-3 ring-1 ring-inset ${feature.tint}`}
              >
                {feature.icon}
              </span>
              <h3 className="mt-5 text-lg font-semibold">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">
                {feature.text}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-700">
                Open{" "}
                <span
                  className="transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                >
                  →
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="routes-heading" className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
            Popular from Cairo
          </p>
          <h2
            id="routes-heading"
            className="mt-1 text-3xl font-bold tracking-tight"
          >
            Where to next?
          </h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ROUTES.map((route) => (
            <Link
              key={route.to}
              href={`/flights/search?from=CAI&to=${route.to}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="relative h-40 overflow-hidden">
                <div className="h-full w-full transition-transform duration-500 group-hover:scale-105">
                  <Landmark code={route.to} />
                </div>
                <span className="absolute left-3 top-3 rounded-full bg-black/30 px-2.5 py-1 text-xs font-bold tracking-wider text-white backdrop-blur">
                  CAI → {route.to}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                  <span className="text-base leading-none" aria-hidden="true">
                    {route.flag}
                  </span>
                  {route.country}
                </p>
                <h3 className="mt-1 text-xl font-bold text-gray-900">
                  {route.city}
                </h3>
                <p className="mt-1 flex-1 text-sm text-gray-600">
                  {route.note}
                </p>
                <span className="mt-4 text-sm font-semibold text-blue-700">
                  Find flights{" "}
                  <span
                    className="inline-block transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
            Simple from start to finish
          </p>
          <h2
            id="steps-heading"
            className="mt-1 text-3xl font-bold tracking-tight"
          >
            How it works
          </h2>
        </div>
        <ol className="grid gap-5 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="relative rounded-2xl border border-gray-200 bg-gray-50/70 p-6"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-900 text-sm font-bold text-amber-300">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">
                {step.text}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <Suspense fallback={null}>
        <GuestCta />
      </Suspense>
    </div>
  );
}
