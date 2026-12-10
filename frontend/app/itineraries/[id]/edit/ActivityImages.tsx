'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { inputClass } from '@/components/FormField';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { ActivityImage } from '@/lib/itinerary-types';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES = 5;
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';
const imageUrl = (path: string) => new URL(path, `${API_URL}/`).toString();

export function ActivityImages({ activityId, images }: { activityId: string; images: ActivityImage[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ActivityImage | null>(null);
  const atLimit = images.length >= MAX_IMAGES;

  async function upload(file: File, input: HTMLInputElement) {
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Choose a JPG or PNG image.');
      input.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image must be 5 MB or smaller.');
      input.value = '';
      return;
    }

    const form = new FormData();
    form.append('file', file);
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/activities/${activityId}/images`, { method: 'POST', body: form });
      input.value = '';
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not upload this image.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteImage() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    try {
      await apiClient(`/activities/${activityId}/images/${pendingDelete._id}`, { method: 'DELETE' });
      setPendingDelete(null);
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not delete this image.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Activity images ({images.length}/{MAX_IMAGES})</p>
        <label className="text-sm">
          <span className="sr-only">Upload a JPG or PNG image</span>
          <input
            type="file"
            accept="image/jpeg,image/png"
            aria-label="Upload activity image"
            className={inputClass}
            disabled={busy || atLimit}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void upload(file, event.currentTarget);
            }}
          />
        </label>
      </div>
      {atLimit && <p className="text-xs text-gray-500">This activity has reached the 5-image limit.</p>}
      {busy && <p role="status" className="text-sm text-gray-500">Saving image changes...</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {images.length === 0 ? (
        <p className="text-sm text-gray-500">No images uploaded for this activity.</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {images.map((image, index) => (
            <li key={image._id} className="flex items-start gap-2 rounded-md border p-2">
              <a href={imageUrl(image.url)} target="_blank" rel="noreferrer" aria-label={`Open activity image ${index + 1}`}>
                <Image
                  src={imageUrl(image.url)}
                  alt={`Activity image ${index + 1}`}
                  width={128}
                  height={96}
                  unoptimized
                  className="h-24 w-32 rounded object-cover"
                />
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingDelete(image)}
                className="text-sm text-red-600 underline disabled:opacity-50"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this image?"
        message="This image will be permanently removed from the activity."
        confirmLabel="Delete image"
        destructive
        loading={busy}
        onConfirm={() => void deleteImage()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
