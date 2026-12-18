'use client';

import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { imageSrc, type Post, type PostImage } from '@/lib/blog';
import { uploadFile } from '@/lib/upload';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { ImageUpload } from '@/components/ImageUpload';
import { refreshPostCache } from '../../actions';

const MAX_IMAGES = 5; // GEN-08

/** BLG-10: add / remove the post's images. Uses the shared <ImageUpload /> and the backend's checks. */
export function ImagesManager({ postId, authorId, initialImages }: { postId: string; authorId: string | null; initialImages: PostImage[] }) {
  const [images, setImages] = useState(initialImages);
  const [toDelete, setToDelete] = useState<PostImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    const post = await uploadFile<Post>(`/posts/${postId}/images`, file); // errors are shown by <ImageUpload />
    setImages(post.images);
    await refreshPostCache(postId, authorId);
  }

  async function remove() {
    if (!toDelete) return;
    setBusy(true);
    setError(null);
    try {
      const post = await apiClient<Post>(`/posts/${postId}/images/${toDelete.id}`, { method: 'DELETE' });
      setImages(post.images);
      await refreshPostCache(postId, authorId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove the image.');
    } finally {
      setBusy(false);
      setToDelete(null);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Images</h2>
      {error && <ErrorState message={error} />}
      {images.length === 0 ? (
        <p className="text-sm text-gray-500">No images yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((image) => (
            <li key={image.id} className="space-y-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageSrc(image.url)} alt="" className="aspect-video w-full rounded-md object-cover" />
              <button type="button" onClick={() => setToDelete(image)} className="text-xs text-red-700 hover:underline">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <ImageUpload onUpload={upload} remaining={MAX_IMAGES - images.length} />
      <ConfirmDialog
        open={!!toDelete}
        title="Remove this image?"
        message="The image will be deleted from the post."
        confirmLabel="Remove"
        destructive
        loading={busy}
        onConfirm={remove}
        onCancel={() => setToDelete(null)}
      />
    </section>
  );
}