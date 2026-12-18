'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh(); // re-runs server components so the navbar updates
    }
  }

  return (
    <button onClick={logout} disabled={busy} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
      {busy ? 'Logging out...' : 'Log out'}
    </button>
  );
}
