import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import type { PostPage } from '@/lib/blog';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { PostEditor } from '../../_components/PostEditor';
import { ImagesManager } from './ImagesManager';
import { ItineraryPicker, type PickableItinerary } from './ItineraryPicker';

export const metadata: Metadata = { title: 'Edit post' };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// BLG-04 / BLG-08 / BLG-10: SSR (loads the post with the author's cookie, drafts included) + Client Components.
export default function EditPostPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/blog/mine" className="text-sm text-blue-600 hover:underline">
        &larr; My posts
      </Link>
      <h1 className="text-3xl font-bold tracking-tight">Edit post</h1>
      <Suspense fallback={<Loading label="Loading post..." />}>
        <EditContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EditContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const user = await requireUser();
  const { id } = await params;
  const justCreated = (await searchParams).created === '1';
  if (!/^[0-9a-fA-F]{24}$/.test(id)) notFound();

  let post: PostPage;
  try {
    post = await apiServer<PostPage>(`/posts/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return <ErrorState message="Could not load the post. Please try again later." />;
  }

  // BLG-04: only the author may edit. The backend also refuses with 403; this just shows a clear message.
  if (post.author.id !== user.userId) {
    return <ErrorState message="You can only edit your own posts." />;
  }

  // BLG-13: my itineraries, for the "attach an itinerary" picker (only public ones can be attached)
  const mine = await apiServer<{ items: PickableItinerary[] }>('/itineraries?page=1&limit=100')
    .then((r) => r.items)
    .catch(() => null);

  return (
    <>
      {justCreated && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          Post saved. You can now add images below.
        </p>
      )}
      <PostEditor post={post} />
      <ImagesManager postId={post.id} authorId={post.author.id} initialImages={post.images} />
      <ItineraryPicker postId={post.id} attached={post.itinerary ?? null} itineraries={mine} />
      <Link href={`/blog/${post.id}`} className="inline-block text-sm text-blue-600 hover:underline">
        View post &rarr;
      </Link>
    </>
  );
}