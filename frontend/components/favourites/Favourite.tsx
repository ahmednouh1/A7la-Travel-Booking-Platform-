import { Suspense } from 'react';
import Link from 'next/link';
import { apiServer } from '@/lib/api.server';
import { getSession } from '@/lib/session';
import type { FavouriteType } from '@/lib/favourites';
import { FavouriteButton } from './FavouriteButton';

/**
 * Drop-in heart for any page: <Favourite targetType="FLIGHT" targetId={id} />
 * Travelers get the toggle, guests get a "log in" link, moderators/admins see nothing.
 */
export function Favourite({ targetType, targetId }: { targetType: FavouriteType; targetId: string }) {
  return (
    <Suspense fallback={<span className="inline-block h-8 w-20" />}>
      <FavouriteInner targetType={targetType} targetId={targetId} />
    </Suspense>
  );
}

async function FavouriteInner({ targetType, targetId }: { targetType: FavouriteType; targetId: string }) {
  const user = await getSession().catch(() => null);
  if (!user) {
    return (
      <Link href="/login" className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800">
        <span aria-hidden="true">♡</span> Log in to save
      </Link>
    );
  }
  if (user.role !== 'USER') return null;
  const status = await apiServer<{ favourited: boolean }>(`/favourites/${targetType}/${targetId}`).catch(() => ({ favourited: false }));
  return <FavouriteButton targetType={targetType} targetId={targetId} initial={status.favourited} />;
}
