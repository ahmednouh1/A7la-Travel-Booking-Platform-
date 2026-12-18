import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <p className="text-7xl font-extrabold tracking-tight text-blue-600">404</p>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">This page could not be found</h1>
      <p className="mt-3 text-gray-600">The link may be wrong, or the page was removed.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          Go to the home page
        </Link>
        <Link href="/flights/search" className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          Search flights
        </Link>
      </div>
    </div>
  );
}
