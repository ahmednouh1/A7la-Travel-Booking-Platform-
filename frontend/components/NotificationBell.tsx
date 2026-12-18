'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api.client';
import type { NotificationList } from '@/lib/notification-types';

const REFRESH_MS = 30000;

export function NotificationBell() {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let active = true;
    // The count is set in the promise callback, never synchronously in the effect.
    const refresh = () => {
      apiClient<NotificationList>('/notifications?limit=1')
        .then((data) => {
          if (active) setUnread(data.unreadCount);
        })
        .catch(() => {
          // keep the last known count
        });
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener('notifications:changed', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('notifications:changed', refresh);
    };
  }, []);

  return (
    <Link
      href="/notifications"
      title="Notifications"
      aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      className="relative inline-flex items-center rounded-full p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </svg>
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-semibold leading-5 text-white ring-2 ring-white">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  );
}