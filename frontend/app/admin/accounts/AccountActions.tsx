'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import type { AccountStatusChange, AdminAccount } from '@/lib/admin-types';

type Action = 'suspend' | 'reactivate';

const COPY: Record<Action, { button: string; title: string; confirm: string; destructive: boolean }> = {
  suspend: { button: 'Suspend', title: 'Suspend this account?', confirm: 'Suspend account', destructive: true },
  reactivate: { button: 'Reactivate', title: 'Reactivate this account?', confirm: 'Reactivate account', destructive: false },
};

export function AccountActions({ account, isSelf }: { account: AdminAccount; isSelf: boolean }) {
  const router = useRouter();
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Backend rules: only ACTIVE can be suspended (never your own account), only SUSPENDED can be reactivated.
  const available: Action | null =
    account.status === 'ACTIVE' && !isSelf ? 'suspend' : account.status === 'SUSPENDED' ? 'reactivate' : null;

  if (!available) {
    return <span className="text-xs text-gray-400">No actions</span>;
  }

  const copy = COPY[available];
  const name = `${account.firstName} ${account.lastName}`;

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await apiClient<AccountStatusChange>(`/admin/accounts/${account.id}/${available}`, { method: 'PATCH' });
      setAction(null);
      router.refresh(); // re-render the server list with the new status
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update the account.');
      setAction(null);
      router.refresh(); // a 409 usually means the status changed elsewhere, so show the current state
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAction(available)}
        className={`text-sm hover:underline ${copy.destructive ? 'text-red-700' : 'text-blue-700'}`}
      >
        {copy.button}
      </button>
      {error && (
        <span role="alert" className="text-xs text-red-700">
          {error}
        </span>
      )}
      <ConfirmDialog
        open={action !== null}
        title={copy.title}
        message={
          available === 'suspend'
            ? `${name} (${account.email}) will not be able to log in until you reactivate the account.`
            : `${name} (${account.email}) will be able to log in again.`
        }
        confirmLabel={copy.confirm}
        destructive={copy.destructive}
        loading={busy}
        onConfirm={run}
        onCancel={() => setAction(null)}
      />
    </>
  );
}