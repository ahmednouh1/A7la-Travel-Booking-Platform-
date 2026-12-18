import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { FAVOURITE_TABS, type FavouriteItem, type FavouriteType } from '@/lib/favourites';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { RemoveFavourite } from './RemoveFavourite';

export const metadata: Metadata = { title: 'My favourites' };

type Props = { searchParams: Promise<{ type?: string }> };

const ICONS: Record<FavouriteType, string> = { FLIGHT: '✈', HOTEL: '🏨', ITINERARY: '🗺', POST: '📝' };

// Bonus: favourites. Dynamic SSR (private, per user).
export default function FavouritesPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">My favourites</h1>
      <Suspense fallback={<Loading label="Loading favourites..." />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: Props) {
  await requireUser(['USER']);
  const { type = '' } = await searchParams;
  const active = FAVOURITE_TABS.some((t) => t.type === type) ? type : '';

  let data: { total: number; items: FavouriteItem[] };
  try {
    data = await apiServer(`/favourites${active ? `?type=${active}` : ''}`);
  } catch {
    return <ErrorState message="Could not load your favourites." />;
  }

  return (
    <>
      <nav aria-label="Filter favourites" className="flex flex-wrap gap-2 text-sm">
        {FAVOURITE_TABS.map((t) => (
          <Link
            key={t.label}
            href={t.type ? `/favourites?type=${t.type}` : '/favourites'}
            className={`rounded-md border px-3 py-1 ${t.type === active ? 'border-blue-600 bg-blue-600 text-white' : 'hover:bg-gray-50 dark:hover:bg-gray-800'}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {data.items.length === 0 ? (
        <EmptyState title="Nothing saved yet" hint="Tap ♡ Save on a flight, hotel, itinerary or blog post to keep it here." />
      ) : (
        <ul className="divide-y rounded-md border">
          {data.items.map((item) => (
            <li key={`${item.targetType}-${item.targetId}`} className="flex items-center gap-4 p-4">
              <span className="text-2xl" aria-hidden="true">
                {ICONS[item.targetType]}
              </span>
              <div className="min-w-0 flex-1">
                {item.available && item.href ? (
                  <Link href={item.href} className="font-medium hover:underline">
                    {item.title}
                  </Link>
                ) : (
                  <p className="font-medium text-gray-500">{item.title}</p>
                )}
                <p className="truncate text-sm text-gray-500">
                  {item.targetType === 'FLIGHT' && item.subtitle ? `Departs ${new Date(item.subtitle).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : item.subtitle}
                </p>
                {!item.available && <p className="text-xs text-red-600">No longer available</p>}
              </div>
              <RemoveFavourite targetType={item.targetType} targetId={item.targetId} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
