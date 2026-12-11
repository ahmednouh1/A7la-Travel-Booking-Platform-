'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';

export type ReportTargetType = 'POST' | 'COMMENT' | 'REVIEW' | 'ITINERARY';

const REASONS = ['Spam', 'Offensive or abusive', 'False or misleading', 'Other'];
const REASON_MAX = 500;

/**
 * GEN-09: report a post, comment, review or itinerary, at most once per item.
 * Shared component: Kero uses it for reviews, Ahmed Hany for itineraries.
 * Usage: <ReportButton targetType="POST" targetId={post.id} />
 */
export function ReportButton({ targetType, targetId }: { targetType: ReportTargetType; targetId: string }) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const fullReason = details.trim() ? `${reason}: ${details.trim()}` : reason;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await apiClient('/reports', { method: 'POST', body: { targetType, targetId, reason: fullReason } });
      setDone(true);
      setOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setNeedsLogin(true); // reporting requires login (BLG-02)
      else if (err instanceof ApiError && err.status === 409) {
        setDone(true); // already reported: GEN-09 allows one report per item
        setOpen(false);
      } else setError(err instanceof ApiError ? err.message : 'Could not send the report. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) return <span className="text-xs text-gray-500">Reported</span>;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-gray-500 hover:text-red-700 hover:underline">
        Report
      </button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) setOpen(false);
        }}
        className="m-auto w-full max-w-md rounded-md p-6 shadow-lg backdrop:bg-black/40"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          Report this {targetType.toLowerCase()}
        </h2>
        {needsLogin ? (
          <p className="mt-3 text-sm">
            Please{' '}
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="text-blue-600 hover:underline">
              log in
            </Link>{' '}
            to report content.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <fieldset className="space-y-1 text-sm">
              <legend className="mb-1 font-medium">Reason</legend>
              {REASONS.map((option) => (
                <label key={option} className="flex items-center gap-2">
                  <input type="radio" name={`reason-${titleId}`} checked={reason === option} onChange={() => setReason(option)} />
                  {option}
                </label>
              ))}
            </fieldset>
            <textarea
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={REASON_MAX - reason.length - 2}
              rows={3}
              placeholder="More details (optional)"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setOpen(false)}
            disabled={busy}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm disabled:opacity-50"
          >
            Cancel
          </button>
          {!needsLogin && (
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send report'}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}