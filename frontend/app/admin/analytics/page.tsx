import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import type { AdminAnalytics } from '@/lib/admin-types';
import { AnalyticsCharts } from './AnalyticsCharts';

export const metadata: Metadata = { title: 'Analytics' };

const RANGES = [7, 30, 90, 365];

type SearchParams = Promise<{ days?: string }>;

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser(['ADMIN']);
  const params = await searchParams;

  const requested = Number.parseInt(params.days ?? '30', 10);
  const days = RANGES.includes(requested) ? requested : 30;

  let data: AdminAnalytics;
  try {
    data = await apiServer<AdminAnalytics>(`/admin/analytics?days=${days}`);
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Analytics could not be loaded.'} />
      </div>
    );
  }

  const isEmpty =
    data.bookingsPerDay.length === 0 &&
    data.revenuePerDay.length === 0 &&
    data.topDestinations.length === 0 &&
    data.usersByRole.length === 0;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Last {data.days} days</p>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Date range">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/admin/analytics?days=${r}`}
            className={`rounded-full border px-3 py-1 text-sm ${
              r === days ? 'bg-blue-700 text-white' : 'bg-white text-gray-900 hover:bg-gray-50'
            }`}
          >
            {r} days
          </Link>
        ))}
      </nav>

      {isEmpty ? (
        <EmptyState title="No analytics yet" hint="Data appears once users book and pay." />
      ) : (
        <AnalyticsCharts data={data} />
      )}
    </div>
  );
}