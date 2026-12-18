import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Admin dashboard' };

const CARDS = [
  { href: '/admin/accounts', title: 'Accounts', icon: '👥', tint: 'bg-blue-50 ring-blue-100', hint: 'Search users and moderators, suspend or reactivate them.' },
  { href: '/admin/moderators/new', title: 'New moderator', icon: '🛡️', tint: 'bg-amber-50 ring-amber-100', hint: 'Create an airline or hotel moderator.' },
  { href: '/admin/providers', title: 'Providers', icon: '🏢', tint: 'bg-emerald-50 ring-emerald-100', hint: 'Deactivate or reactivate airlines and hotels.' },
  { href: '/admin/bookings', title: 'Bookings', icon: '🧾', tint: 'bg-violet-50 ring-violet-100', hint: 'Inspect all flight and hotel bookings.' },
  { href: '/admin/reports', title: 'Reports', icon: '🚩', tint: 'bg-rose-50 ring-rose-100', hint: 'Review reported content and take action.' },
  { href: '/admin/audit-logs', title: 'Audit logs', icon: '📜', tint: 'bg-gray-100 ring-gray-200', hint: 'See who did what, and when.' },
  { href: '/admin/analytics', title: 'Analytics', icon: '📈', tint: 'bg-sky-50 ring-sky-100', hint: 'Bookings, revenue, top destinations and users by role.' },
];

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Admin dashboard</h1>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group block rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg"
          >
            <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl text-xl ring-1 ring-inset ${card.tint}`} aria-hidden="true">
              {card.icon}
            </span>
            <h2 className="mt-4 text-lg font-semibold">{card.title}</h2>
            <p className="mt-1 text-sm text-gray-600">{card.hint}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}