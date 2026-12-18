'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { fullPageLoad } from '@/lib/full-page-load';

// ACC-12: deactivation always asks for confirmation first.
export function DeactivateAccount() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deactivate() {
    setBusy(true);
    setError(null);
    try {
      await apiClient('/users/me', { method: 'DELETE' }); // backend also clears the cookie
      fullPageLoad('/'); // full page load so pages cached while logged in are dropped
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not deactivate the account.');
      setBusy(false);
      setOpen(false);
    }
  }

  return (
    <>
      {error && <ErrorState message={error} />}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700 hover:bg-red-50"
      >
        Deactivate my account
      </button>
      <ConfirmDialog
        open={open}
        title="Deactivate your account?"
        message="You will be logged out and will not be able to log in with this account again. If you still have an upcoming confirmed flight or hotel booking, cancel it first."
        confirmLabel="Yes, deactivate"
        destructive
        loading={busy}
        onConfirm={deactivate}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
