import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { Pagination } from '@/components/Pagination';
import type { PaginatedAuditLogs } from '@/lib/audit-log-types';

export const metadata: Metadata = { title: 'Audit logs' };

const PAGE_SIZE = 20;

type SearchParams = Promise<{ page?: string }>;

const dateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(value));

/** Compact JSON for the free-form details object. */
function formatDetails(details?: Record<string, unknown>) {
  if (!details || Object.keys(details).length === 0) return '-';
  return JSON.stringify(details);
}

export default function AdminAuditLogsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading label="Loading audit logs..." />}>
      <AuditLogsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditLogsContent({ searchParams }: { searchParams: SearchParams }) {
  await requireUser(['ADMIN']);
  const params = await searchParams;

  const requested = Number.parseInt(params.page ?? '1', 10);
  const pageParam = Number.isNaN(requested) || requested < 1 ? 1 : requested;

  let data: PaginatedAuditLogs;
  try {
    data = await apiServer<PaginatedAuditLogs>(`/admin/audit-logs?page=${pageParam}&limit=${PAGE_SIZE}`);
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Audit logs</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Audit logs could not be loaded.'} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Audit logs</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{data.total} entries, newest first</p>
      </header>

      {data.items.length === 0 ? (
        <EmptyState title="No audit log entries yet" hint="Admin actions such as suspending an account will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white text-gray-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((entry) => (
                <tr key={entry._id} className="border-b align-top last:border-0">
                  <td className="whitespace-nowrap px-4 py-3">{dateTime(entry.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-800">
                      {entry.action.replaceAll('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs" title={entry.actorId}>
                    {entry.actorId.slice(-8)}
                  </td>
                  <td className="px-4 py-3">
                    <div>{entry.targetType}</div>
                    {entry.targetId && (
                      <div className="font-mono text-xs text-gray-500" title={entry.targetId}>
                        {entry.targetId.slice(-8)}
                      </div>
                    )}
                  </td>
                  <td className="max-w-xs break-words px-4 py-3 font-mono text-xs text-gray-600">
                    {formatDetails(entry.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.pages} basePath="/admin/audit-logs" />
    </div>
  );
}