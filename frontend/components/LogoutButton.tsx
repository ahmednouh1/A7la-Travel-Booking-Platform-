'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { fullPageLoad } from '@/lib/full-page-load';

export function LogoutButton() {
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } finally {
      fullPageLoad('/login'); // full page load clears pages cached while logged in
    }
  }

  return (
    <button onClick={logout} disabled={busy} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
      {busy ? 'Logging out...' : 'Log out'}
    </button>
  );
}
