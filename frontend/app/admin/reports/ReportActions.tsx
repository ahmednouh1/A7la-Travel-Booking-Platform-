'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type {
  AdminReportItem,
  ContentDeleteResult,
  ReportReviewResult,
} from '@/lib/admin-report-types';

type Kind = 'dismiss' | 'hide' | 'delete';

export function ReportActions({ report }: { report: AdminReportItem }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isOpen = report.status === 'OPEN';
  const moderatable = report.targetType === 'POST' || report.targetType === 'COMMENT';
  const noun = report.targetType === 'POST' ? 'post' : 'comment';

  const canDismiss = isOpen;
  const canHide = isOpen && moderatable;
  const canDelete = moderatable && report.status !== 'DISMISSED';

  async function run() {
    if (!kind) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (kind === 'delete') {
        const result = await apiClient<ContentDeleteResult>(
          `/admin/content/${report.targetType}/${report.targetId}`,
          { method: 'DELETE' },
        );
        setNotice(`${result.message}. The report is still ${report.status}; dismiss it to close it.`);
      } else {
        const result = await apiClient<ReportReviewResult>(`/admin/reports/${report._id}`, {
          method: 'PATCH',
          body: { status: kind === 'dismiss' ? 'DISMISSED' : 'ACTION_TAKEN' },
        });
        setNotice(result.message);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The action could not be completed.');
    } finally {
      setKind(null);
      setBusy(false);
      router.refresh(); // a 409 means someone else already reviewed it, so show the current state
    }
  }

  const dialog: Record<Kind, { title: string; message: string; confirmLabel: string; destructive: boolean }> = {
    dismiss: {
      title: 'Dismiss this report?',
      message: 'The report is closed and the content stays visible. This cannot be undone.',
      confirmLabel: 'Dismiss',
      destructive: false,
    },
    hide: {
      title: `Hide this ${noun}?`,
      message: `The reported ${noun} is hidden from other users and the report is marked as action taken. This cannot be undone from this page.`,
      confirmLabel: 'Hide content',
      destructive: true,
    },
    delete: {
      title: `Delete this ${noun}?`,
      message: `This permanently deletes the ${noun} and cannot be undone. The report itself stays as it is, so dismiss it afterwards.`,
      confirmLabel: 'Delete permanently',
      destructive: true,
    },
  };

  const current = kind ? dialog[kind] : null;

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {canDismiss && (
          <button type="button" onClick={() => setKind('dismiss')} className="text-sm text-blue-700 hover:underline">
            Dismiss
          </button>
        )}
        {canHide && (
          <button type="button" onClick={() => setKind('hide')} className="text-sm text-red-700 hover:underline">
            Take action (hide)
          </button>
        )}
        {canDelete && (
          <button type="button" onClick={() => setKind('delete')} className="text-sm text-red-700 hover:underline">
            Delete content
          </button>
        )}
        {!canDismiss && !canHide && !canDelete && <span className="text-xs text-gray-500">No actions</span>}
      </div>
      {isOpen && !moderatable && (
        <p className="text-xs text-gray-500">Only dismissal is supported for {report.targetType.toLowerCase()} reports.</p>
      )}
      {notice && <p role="status" className="text-xs text-green-700">{notice}</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <ConfirmDialog
        open={kind !== null}
        title={current?.title ?? ''}
        message={current?.message ?? ''}
        confirmLabel={current?.confirmLabel ?? 'Confirm'}
        destructive={current?.destructive ?? false}
        loading={busy}
        onConfirm={run}
        onCancel={() => setKind(null)}
      />
    </div>
  );
}