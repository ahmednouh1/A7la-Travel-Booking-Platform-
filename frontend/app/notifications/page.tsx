import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { apiServer } from '@/lib/api.server';
import { requireUser } from '@/lib/auth';
import type { NotificationList } from '@/lib/notification-types';
import { MarkReadButton } from './MarkReadButton';

export const metadata: Metadata = { title: 'Notifications' };

type SearchParams = Promise<{ page?: string }>;

function typeLabel(type: string): string {
  const text = type.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
}

export default function NotificationsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading label="Loading notifications..." />}>
      <NotificationsData searchParams={searchParams} />
    </Suspense>
  );
}

async function NotificationsData({ searchParams }: { searchParams: SearchParams }) {
  await requireUser();
  const { page: rawPage } = await searchParams;
  const page = Math.max(1, Number.parseInt(rawPage ?? '1', 10) || 1);

  let data: NotificationList;
  try {
    data = await apiServer<NotificationList>(`/notifications?page=${page}&limit=10`);
  } catch (cause) {
    return <ErrorState message={cause instanceof Error ? cause.message : 'Could not load your notifications.'} />;
  }

  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="flex items-baseline justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Notifications</h1>
        <p className="text-sm text-gray-600">{data.unreadCount} unread</p>
      </header>

      {data.total === 0 ? (
        <EmptyState title="No notifications yet" hint="We will tell you here when something happens with your bookings." />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No notifications on this page"
          action={
            <Link href="/notifications" className="text-blue-600 hover:underline">
              Back to the first page
            </Link>
          }
        />
      ) : (
        <ul className="divide-y rounded-md border">
          {data.items.map((item) => (
            <li key={item._id} className={`flex items-start justify-between gap-4 p-4 ${item.isRead ? '' : 'bg-blue-50'}`}>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {!item.isRead && <span aria-label="Unread" className="h-2 w-2 rounded-full bg-blue-600" />}
                  {typeLabel(item.type)}
                </p>
                <p className="mt-1 text-sm text-gray-700">{item.message}</p>
                <p className="mt-1 text-xs text-gray-500">{formatDate(item.createdAt)}</p>
              </div>
              {!item.isRead && <MarkReadButton id={item._id} />}
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={`/notifications?page=${page - 1}`} className="text-blue-600 hover:underline">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-gray-600">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={`/notifications?page=${page + 1}`} className="text-blue-600 hover:underline">
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}