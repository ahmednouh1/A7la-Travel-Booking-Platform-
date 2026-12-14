import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import type { ReactNode } from 'react';
import { getSession } from '@/lib/session';

export const metadata: Metadata = {
  title: 'Home',
  description: 'Plan itineraries, book flights and hotels, and share your trips.',
};

/** Same fallback as the Navbar: if the backend is down, treat the visitor as a guest. */
async function safeSession() {
  try {
    return await getSession();
  } catch {
    return null;
  }
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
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

const FEATURES: { href: string; title: string; text: string; icon: ReactNode }[] = [
  {
    href: '/flights/search',
    title: 'Flights',
    text: 'Search one-way and round-trip flights, compare cabins and prices, and book your seats.',
    icon: (
      <Icon>
        <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
      </Icon>
    ),
  },
  {
    href: '/hotels/search',
    title: 'Hotels',
    text: 'Find a hotel by destination and dates, then book one or more rooms in a single reservation.',
    icon: (
      <Icon>
        <path d="M3 21h18M6 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M9 8h2M9 12h2M9 16h2M13 8h1M13 12h1M13 16h1" />
      </Icon>
    ),
  },
  {
    href: '/itineraries/public',
    title: 'Explore trips',
    text: 'Browse itineraries shared by other travelers and clone one to make it your own.',
    icon: (
      <Icon>
        <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
        <circle cx="12" cy="11" r="2" />
      </Icon>
    ),
  },
  {
    href: '/blog',
    title: 'Travel blog',
    text: 'Read stories and tips from the community, and share your own experiences.',
    icon: (
      <Icon>
        <path d="M4 4h12l4 4v12H4z" />
        <path d="M16 4v4h4M8 12h8M8 16h8" />
      </Icon>
    ),
  },
];

const STEPS = [
  { title: 'Search', text: 'Compare flights and hotels for your dates, with prices in one place.' },
  { title: 'Book and pay', text: 'Hold your seats or rooms, accept the policies, and pay securely.' },
  { title: 'Plan and share', text: 'Build a day-by-day itinerary with a budget, then share it or write about it.' },
];

/**
 * Only guests see the "Create an account" call to action.
 * This is the only part of the page that reads the session, so it lives in its
 * own component and is wrapped in <Suspense> below. That keeps the rest of the
 * homepage prerenderable.
 */
async function GuestCta() {
  const user = await safeSession();
  if (user) return null;

  return (
    <section className="rounded-2xl border border-gray-200 p-8 text-center dark:border-gray-800">
      <h2 className="text-2xl font-bold">Ready to start planning?</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600 dark:text-gray-400">
        Create a free account to book trips, build itineraries and share your stories.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link
          href="/register"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Create an account
        </Link>
        <Link
          href="/itineraries/public"
          className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-900"
        >
          Explore trips
        </Link>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="space-y-14 pb-10">
      <section className="rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 px-6 py-14 text-center text-white sm:px-10 sm:py-20">
        <p className="text-sm font-medium uppercase tracking-widest text-blue-100">A7la Travel</p>
        <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">
          Plan it. Book it. Share it.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-blue-100 sm:text-lg">
          Flights, hotels, day-by-day itineraries and a budget that adds up, all in one place.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link
            href="/flights/search"
            className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 shadow hover:bg-blue-50"
          >
            Search flights
          </Link>
          <Link
            href="/hotels/search"
            className="rounded-lg border border-white/60 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
          >
            Search hotels
          </Link>
        </div>
      </section>

      <section aria-labelledby="features-heading" className="space-y-5">
        <h2 id="features-heading" className="text-2xl font-bold">
          Everything for your trip
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <Link
              key={feature.href}
              href={feature.href}
              className="group rounded-xl border border-gray-200 p-5 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-gray-800 dark:hover:border-blue-500"
            >
              <span className="inline-flex rounded-lg bg-blue-50 p-2.5 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {feature.icon}
              </span>
              <h3 className="mt-4 text-lg font-semibold">{feature.title}</h3>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{feature.text}</p>
              <span className="mt-3 inline-block text-sm font-medium text-blue-700 group-hover:underline dark:text-blue-300">
                Open
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="space-y-5">
        <h2 id="steps-heading" className="text-2xl font-bold">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-gray-200 p-5 dark:border-gray-800">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                {index + 1}
              </span>
              <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{step.text}</p>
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