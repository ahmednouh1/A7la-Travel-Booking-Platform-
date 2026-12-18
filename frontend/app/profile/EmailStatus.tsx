'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';

/** ACC-02 (bonus): shows whether the email address is verified, with a resend link if not. */
export function EmailStatus({ verified }: { verified: boolean }) {
  const [state, setState] = useState<{ kind: 'idle' | 'sending' | 'ok' | 'error'; text?: string }>({ kind: 'idle' });

  if (verified) {
    return (
      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
        ✓ Verified
      </span>
    );
  }

  async function resend() {
    setState({ kind: 'sending' });
    try {
      const res = await apiClient<{ message: string }>('/auth/resend-verification', { method: 'POST' });
      setState({ kind: 'ok', text: res.message });
    } catch (error) {
      setState({ kind: 'error', text: error instanceof ApiError ? error.message : 'Could not send the email.' });
    }
  }

  return (
    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/25">
        Not verified
      </span>
      <button type="button" onClick={resend} disabled={state.kind === 'sending'} className="font-semibold text-blue-700 hover:underline disabled:opacity-50">
        {state.kind === 'sending' ? 'Sending...' : 'Resend verification email'}
      </button>
      {state.text && <span className={state.kind === 'error' ? 'text-red-700' : 'text-green-700'}>{state.text}</span>}
    </span>
  );
}
