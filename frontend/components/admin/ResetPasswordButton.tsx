'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { passwordSchema } from '@/lib/validation';
import { inputClass } from '@/components/FormField';

/**
 * ACC-07a: the admin sets a temporary password for a user who forgot theirs.
 * Ali: drop <ResetPasswordButton userId={account.id} email={account.email} /> in each row of /admin/accounts.
 */
export function ResetPasswordButton({ userId, email }: { userId: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const check = passwordSchema.safeParse(password);
    if (!check.success) {
      setError(check.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/admin/users/${userId}/reset-password`, { method: 'POST', body: { newPassword: password } });
      setDone(true);
      setOpen(false);
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reset the password.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <span className="inline-flex items-center gap-2">
        <button type="button" onClick={() => { setOpen(true); setDone(false); }} className="rounded-md border px-2 py-1 text-xs hover:bg-gray-100">
          Reset password
        </button>
        {done && <span className="text-xs text-green-700">Password reset. Send it to {email} privately.</span>}
      </span>
    );
  }

  return (
    <form onSubmit={submit} className="inline-flex flex-wrap items-center gap-2" noValidate>
      <input
        type="text"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="New temporary password"
        aria-label={`New password for ${email}`}
        autoComplete="off"
        className={`${inputClass} w-56`}
      />
      <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 shadow-sm px-3 py-1 text-xs text-white disabled:opacity-50">
        {busy ? 'Saving...' : 'Save'}
      </button>
      <button type="button" onClick={() => { setOpen(false); setError(null); }} disabled={busy} className="rounded-md border px-3 py-1 text-xs">
        Cancel
      </button>
      {error && <span className="w-full text-xs text-red-600">{error}</span>}
    </form>
  );
}
