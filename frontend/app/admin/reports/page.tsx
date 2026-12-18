import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';
import type { AdminReportList, AdminReportItem } from '@/lib/admin-report-types';
import { ReportActions } from './ReportActions';

export const metadata: Metadata = { title: 'Reports' };

const STATUS_LABEL: Record<AdminReportItem['status'], string> = {
  OPEN: 'OPEN',
  DISMISSED: 'DISMISSED',
  ACTION_TAKEN: 'ACTION TAKEN',
};

const STATUS_CLASS: Record<AdminReportItem['status'], string> = {
  OPEN: 'bg-amber-100 text-amber-900',
  DISMISSED: 'bg-gray-100 text-gray-800',
  ACTION_TAKEN: 'bg-green-100 text-green-900',
};

function contentHref(report: AdminReportItem): string | null {
  if (report.targetType === 'POST') return `/blog/${report.targetId}`;
  if (report.targetType === 'ITINERARY') return `/itineraries/public/${report.targetId}`;
  return null;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireUser(['ADMIN']);

  const { page: rawPage } = await searchParams;
  const parsed = Number.parseInt(rawPage ?? '1', 10);
  const page = Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;

  let data: AdminReportList;
  try {
    data = await apiServer<AdminReportList>(`/admin/reports?page=${page}&limit=10`);
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Reports could not be loaded.'} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Reports</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {data.total} {data.total === 1 ? 'report' : 'reports'}, newest first. Times are in UTC.
        </p>
      </header>

      {data.items.length === 0 ? (
        <EmptyState
          title={page > 1 ? 'No reports on this page' : 'No reports yet'}
          hint={page > 1 ? 'Go back to the first page.' : 'Reported posts, comments, reviews and itineraries will appear here.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white text-gray-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
              <tr>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Reporter</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reported</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((report) => {
                const href = contentHref(report);
                return (
                  <tr key={report._id} className="border-b align-top last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-medium">{report.targetType}</div>
                      <div className="font-mono text-xs text-gray-500" title={report.targetId}>
                        {report.targetId.slice(-8)}
                      </div>
                      {href && (
                        <Link href={href} target="_blank" className="text-xs text-blue-700 hover:underline">
                          View content
                        </Link>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3 whitespace-pre-wrap break-words">{report.reason}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600" title={report.reporterId}>
                      {report.reporterId.slice(-8)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLASS[report.status]}`}>
                        {STATUS_LABEL[report.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(report.createdAt)}</td>
                    <td className="px-4 py-3">
                      <ReportActions report={report} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.pages} basePath="/admin/reports" query={{}} />
    </div>
  );
}