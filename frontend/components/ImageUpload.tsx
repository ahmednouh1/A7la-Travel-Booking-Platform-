'use client';

import { useId, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-error';

// GEN-08: JPG or PNG only, max 5 MB each, max 5 images per post / activity / hotel.
const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_BYTES = 5 * 1024 * 1024;

type ImageUploadProps = {
  /** Uploads one file (e.g. uploadFile(`/posts/${id}/images`, file)). Throw to show an error. */
  onUpload: (file: File) => Promise<void>;
  /** How many more images may be added (5 minus the images already attached). */
  remaining: number;
  label?: string;
};

/**
 * Shared image input (used by the blog editor and by Ahmed's activity images).
 * It checks type, size and count BEFORE uploading, so the user gets a clear message without a wasted request.
 * The backend still checks the real file content, so this is only for a better user experience.
 */
export function ImageUpload({ onUpload, remaining, label = 'Add images' }: ImageUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (inputRef.current) inputRef.current.value = ''; // allow choosing the same file again
    if (files.length === 0) return;

    const problems: string[] = [];
    if (files.length > remaining) {
      problems.push(`You can add ${remaining} more image${remaining === 1 ? '' : 's'} (maximum 5).`);
    }
    const valid = files.slice(0, Math.max(remaining, 0)).filter((file) => {
      if (!ALLOWED_TYPES.includes(file.type)) {
        problems.push(`${file.name}: only JPG or PNG images are allowed.`);
        return false;
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name}: the image is larger than 5 MB.`);
        return false;
      }
      return true;
    });

    setUploading(true);
    for (const file of valid) {
      try {
        await onUpload(file);
      } catch (error) {
        problems.push(`${file.name}: ${error instanceof ApiError ? error.message : 'upload failed.'}`);
      }
    }
    setUploading(false);
    setErrors(problems);
  }

  const disabled = uploading || remaining <= 0;

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-sm font-medium">
        {label} <span className="font-normal text-gray-500">(JPG or PNG, max 5 MB, {Math.max(remaining, 0)} left)</span>
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        disabled={disabled}
        onChange={(event) => handleFiles(event.target.files)}
        className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50"
      />
      {uploading && <p className="text-sm text-gray-500">Uploading...</p>}
      {remaining <= 0 && <p className="text-sm text-gray-500">Maximum of 5 images reached.</p>}
      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 text-sm text-red-700">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}