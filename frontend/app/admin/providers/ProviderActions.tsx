'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { AdminProviderItem, ProviderStatusChange } from '@/lib/admin-provider-types';

export function ProviderActions({ provider }: { provider: AdminProviderItem }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const deactivating = provider.isActive;
  const action = deactivating ? 'deactivate' : 'reactivate';
  const label = provider.name ?? (provider.providerType === 'airline' ? 'This airline' : 'This hotel');

  async function run() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiClient<ProviderStatusChange>(
        `/admin/providers/${provider.providerType}/${provider.id}/${action}`,
        { method: 'PATCH' },
      );
      setNotice(
        deactivating
          ? `${result.message}. ${result.notificationsSent} user(s) notified${result.notificationsFailed ? `, ${result.notificationsFailed} failed` : ''}.`
          : result.message,
      );
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the provider.');
      setOpen(false);
      router.refresh(); // a 409 means the status changed elsewhere, so show the current state
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`text-sm hover:underline ${deactivating ? 'text-red-700' : 'text-blue-700'}`}
      >
        {deactivating ? 'Deactivate' : 'Reactivate'}
      </button>
      {notice && <p role="status" className="text-xs text-green-700">{notice}</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <ConfirmDialog
        open={open}
        title={deactivating ? `Deactivate ${label}?` : `Reactivate ${label}?`}
        message={
          deactivating
            ? 'It will be hidden from new searches and bookings. Existing confirmed bookings stay valid, and users with future confirmed bookings will be notified.'
            : 'It will be visible in searches and bookable again. No notifications are sent.'
        }
        confirmLabel={deactivating ? 'Deactivate' : 'Reactivate'}
        destructive={deactivating}
        loading={busy}
        onConfirm={run}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}