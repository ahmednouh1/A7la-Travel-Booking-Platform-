'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { BODY_MAX, MAX_TAGS, TAG_MAX, TITLE_MAX, type Post, type PostStatus } from '@/lib/blog';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass } from '@/components/FormField';
import { refreshPostCache } from '../actions';

/** "Egypt, luxor, egypt" -> ["egypt", "luxor"] (same normalisation as the backend, BLG-08). */
function parseTags(text: string): string[] {
  return [...new Set(text.split(',').map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
}

// Same rules as the backend DTO. The backend still validates everything (GEN-13).
const schema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(TITLE_MAX, `Maximum ${TITLE_MAX} characters`),
  body: z.string().trim().min(1, 'Write something first').max(BODY_MAX, `Maximum ${BODY_MAX} characters`),
  tags: z
    .string()
    .refine((text) => parseTags(text).length <= MAX_TAGS, `Maximum ${MAX_TAGS} tags`)
    .refine((text) => parseTags(text).every((tag) => tag.length <= TAG_MAX), `Each tag can have at most ${TAG_MAX} characters`),
  status: z.enum(['DRAFT', 'PUBLISHED']),
});
type EditorValues = z.infer<typeof schema>;

type PostEditorProps = { post?: Post }; // no post = create a new one

/** BLG-01 / BLG-04 / BLG-08: create or edit a post, as Draft or Published. */
export function PostEditor({ post }: PostEditorProps) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<EditorValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: post?.title ?? '',
      body: post?.body ?? '',
      tags: post?.tags.join(', ') ?? '',
      status: post?.status ?? 'DRAFT',
    },
  });
  const bodyLength = useWatch({ control, name: 'body' }).length;

  async function onSubmit(values: EditorValues) {
    setServerError(null);
    setSaved(false);
    const payload = { title: values.title.trim(), body: values.body.trim(), tags: parseTags(values.tags), status: values.status as PostStatus };
    try {
      if (post) {
        const updated = await apiClient<Post>(`/posts/${post.id}`, { method: 'PATCH', body: payload });
        await refreshPostCache(updated.id, updated.author.id);
        reset({ title: updated.title, body: updated.body, tags: updated.tags.join(', '), status: updated.status });
        setSaved(true);
        router.refresh();
      } else {
        const created = await apiClient<Post>('/posts', { method: 'POST', body: payload });
        await refreshPostCache(created.id, created.author.id);
        // Images belong to an existing post, so the next step is the edit page where they can be added (BLG-10).
        router.push(`/blog/${created.id}/edit?created=1`);
      }
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Could not save the post. Please try again.');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError && <ErrorState message={serverError} />}

      <FormField label="Title" htmlFor="title" error={errors.title?.message}>
        <input id="title" maxLength={TITLE_MAX} className={inputClass} {...register('title')} />
      </FormField>

      <FormField label="Story" htmlFor="body" error={errors.body?.message}>
        <textarea id="body" rows={12} maxLength={BODY_MAX} className={inputClass} {...register('body')} />
        <p className="text-right text-xs text-gray-500">
          {bodyLength}/{BODY_MAX}
        </p>
      </FormField>

      <FormField label={`Tags (comma separated, max ${MAX_TAGS})`} htmlFor="tags" error={errors.tags?.message}>
        <input id="tags" placeholder="egypt, luxor, budget" className={inputClass} {...register('tags')} />
      </FormField>

      <fieldset className="space-y-1 text-sm">
        <legend className="font-medium">Status</legend>
        <label className="mr-6 inline-flex items-center gap-2">
          <input type="radio" value="DRAFT" {...register('status')} /> Draft (only you can see it)
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" value="PUBLISHED" {...register('status')} /> Published (visible to everyone)
        </label>
      </fieldset>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isSubmitting || (!!post && !isDirty)}
          className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isSubmitting ? 'Saving...' : post ? 'Save changes' : 'Create post'}
        </button>
        {saved && !isDirty && <span className="text-sm text-green-700">Saved</span>}
      </div>
    </form>
  );
}