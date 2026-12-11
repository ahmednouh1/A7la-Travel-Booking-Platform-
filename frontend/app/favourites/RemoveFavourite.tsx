'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import type { FavouriteType } from '@/lib/favourites';

export function RemoveFavourite({ targetType, targetId }: { targetType: FavouriteType; targetId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      await apiClient(`/favourites/${targetType}/${targetId}`, { method: 'DELETE' });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={remove} disabled={busy} className="text-sm text-red-600 hover:underline disabled:opacity-50">
      {busy ? 'Removing...' : 'Remove'}
    </button>
  );
}
