import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import type { AdminProviderList } from '@/lib/admin-provider-types';
import { ProviderActions } from './ProviderActions';

export const metadata: Metadata = { title: 'Providers' };

export default async function AdminProvidersPage() {
  await requireUser(['ADMIN']);

  let data: AdminProviderList;
  try {
    data = await apiServer<AdminProviderList>('/admin/providers');
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Providers</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Providers could not be loaded.'} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Providers</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{data.total} airlines and hotels</p>
      </header>

      {data.items.length === 0 ? (
        <EmptyState title="No providers yet" hint="Airlines and hotels will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white text-gray-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={`${p.providerType}-${p.id}`} className="border-b align-top last:border-0">
                  <td className="px-4 py-3 capitalize">{p.providerType}</td>
                  <td className="px-4 py-3">
                    {p.name ?? <span className="text-gray-500">{p.providerType === 'airline' ? 'Unnamed airline' : 'Unnamed hotel'}</span>}
                    <div className="font-mono text-xs text-gray-500" title={p.id}>{p.id.slice(-8)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-800">
                      {p.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <ProviderActions provider={p} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}