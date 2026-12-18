import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { Loading } from '@/components/Loading';
import { PostEditor } from '../_components/PostEditor';

export const metadata: Metadata = { title: 'Write a post' };

// BLG-01: SSR (login check on the server) + Client Component (the interactive form).
export default function NewPostPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Write a post</h1>
      <Suspense fallback={<Loading />}>
        <NewPostForm />
      </Suspense>
    </div>
  );
}

async function NewPostForm() {
  await requireUser(); // guest -> /login (proxy.ts already redirects; this is the server-side check)
  return (
    <>
      <PostEditor />
      <p className="text-sm text-gray-500">You can add up to 5 images after the post is created.</p>
    </>
  );
}