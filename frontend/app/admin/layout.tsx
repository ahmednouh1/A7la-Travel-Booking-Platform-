import type { ReactNode } from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { Loading } from '@/components/Loading';

const SECTIONS = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/accounts', label: 'Accounts' },
  { href: '/admin/moderators/new', label: 'New moderator' },
  { href: '/admin/providers', label: 'Providers' },
  { href: '/admin/bookings', label: 'Bookings' },
  { href: '/admin/reports', label: 'Reports' },
  { href: '/admin/audit-logs', label: 'Audit logs' },
];

/** Second line of defence after proxy.ts: guests and non-admins are redirected on the server. */
async function AdminGuard({ children }: { children: ReactNode }) {
  await requireUser(['ADMIN']);
  return <>{children}</>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6 py-4">
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2 border-b pb-3">
        {SECTIONS.map((section) => (
          <Link key={section.href} href={section.href} className="rounded-md px-3 py-1.5 text-sm hover:bg-gray-100 hover:text-gray-900">
            {section.label}
          </Link>
        ))}
      </nav>
      <Suspense fallback={<Loading />}>
        <AdminGuard>{children}</AdminGuard>
      </Suspense>
    </div>
  );
}