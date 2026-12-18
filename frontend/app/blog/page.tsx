import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { apiServer } from '@/lib/api.server';
import { firstParam, pageParam, type Paginated, type PostSummary } from '@/lib/blog';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { PostList } from './_components/PostList';
import { SearchForm } from './_components/SearchForm';

export const metadata: Metadata = {
  title: 'Travel blog',
  description: 'Read travel stories and tips from other travellers.',
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// BLG-02 / BLG-09: Dynamic SSR, because the results depend on ?q, ?tag and ?page of each request.
export default function BlogPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Travel blog</h1>
          <p className="text-sm text-gray-500">Stories and tips from other travellers.</p>
        </div>
        <div className="flex gap-2 text-sm">
          <Link href="/blog/mine" className="rounded-md border px-3 py-2 hover:bg-gray-100">
            My posts
          </Link>
          <Link href="/blog/new" className="rounded-lg bg-blue-600 shadow-sm px-3 py-2 text-white hover:bg-blue-700">
            Write a post
          </Link>
        </div>
      </div>
      {/* searchParams is request data, so the part that reads it streams in inside Suspense */}
      <Suspense fallback={<Loading label="Loading posts..." />}>
        <BlogResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BlogResults({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = firstParam(params.q);
  const tag = firstParam(params.tag)?.toLowerCase();
  const page = pageParam(params.page);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (q) query.set('q', q);
  if (tag) query.set('tag', tag);

  let data: Paginated<PostSummary>;
  try {
    data = await apiServer<Paginated<PostSummary>>(`/posts?${query.toString()}`);
  } catch {
    return (
      <>
        <SearchForm q={q} tag={tag} />
        <ErrorState message="Could not load the blog posts. Please try again later." />
      </>
    );
  }

  return (
    <>
      <SearchForm q={q} tag={tag} />
      {(q || tag) && (
        <p className="text-sm text-gray-600">
          {data.total} result{data.total === 1 ? '' : 's'}
          {q && <> for &quot;{q}&quot;</>}
          {tag && <> tagged #{tag}</>}
        </p>
      )}
      <PostList
        data={data}
        basePath="/blog"
        query={{ q, tag }}
        emptyTitle={q || tag ? 'No results' : 'No posts yet'}
        emptyHint={q || tag ? 'Try another keyword or tag.' : 'Be the first to share a trip.'}
        emptyAction={
          !(q || tag) && (
            <Link href="/blog/new" className="text-sm text-blue-600 hover:underline">
              Write a post
            </Link>
          )
        }
      />
    </>
  );
}