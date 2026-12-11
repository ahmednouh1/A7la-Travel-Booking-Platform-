import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Admin dashboard' };

const CARDS = [
  { href: '/admin/accounts', title: 'Accounts', hint: 'Search users and moderators, suspend or reactivate them.' },
  { href: '/admin/moderators/new', title: 'New moderator', hint: 'Create an airline or hotel moderator.' },
  { href: '/admin/providers', title: 'Providers', hint: 'Deactivate or reactivate airlines and hotels.' },
  { href: '/admin/bookings', title: 'Bookings', hint: 'Inspect all flight and hotel bookings.' },
  { href: '/admin/reports', title: 'Reports', hint: 'Review reported content and take action.' },
  { href: '/admin/audit-logs', title: 'Audit logs', hint: 'See who did what, and when.' },
  { href: '/admin/analytics', title: 'Analytics', hint: 'Bookings, revenue, top destinations and users by role.' },
];

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-medium text-blue-700 dark:text-blue-400">ADMIN</p>
        <h1 className="mt-1 text-2xl font-semibold">Admin dashboard</h1>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="block rounded-xl border bg-white p-5 text-gray-900 transition hover:border-blue-400 hover:shadow-sm"
          >
            <h2 className="text-lg font-semibold">{card.title}</h2>
            <p className="mt-1 text-sm text-gray-600">{card.hint}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}