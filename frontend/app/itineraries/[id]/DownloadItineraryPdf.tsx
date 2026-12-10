'use client';

import { useState } from 'react';
import { apiDownload } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';

export function DownloadItineraryPdf({ itineraryId, title }: { itineraryId: string; title: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setLoading(true);
    setError(null);
    try {
      const pdf = await apiDownload(`/itineraries/${itineraryId}/pdf`);
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      const filename = title.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '') || 'itinerary';
      link.href = url;
      link.download = `${filename}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not download the itinerary PDF.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={loading}
        onClick={() => void download()}
        className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
      >
        {loading ? 'Preparing PDF...' : 'Download PDF'}
      </button>
      {loading && <p role="status" className="text-sm text-gray-500">Preparing your itinerary PDF...</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
