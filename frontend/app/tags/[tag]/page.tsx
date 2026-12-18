import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { apiServer } from '@/lib/api.server';
import { pageParam, type Paginated, type PostSummary } from '@/lib/blog';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { PostList } from '@/app/blog/_components/PostList';

type Params = Promise<{ tag: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { tag } = await params;
  return { title: `#${decodeURIComponent(tag)}`, description: `Travel posts tagged #${decodeURIComponent(tag)}.` };
}

// BLG-08: posts with one tag. Dynamic SSR (depends on the tag and ?page of each request).
export default function TagPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <Link href="/blog" className="text-sm text-blue-600 hover:underline">
        &larr; All posts
      </Link>
      <Suspense fallback={<Loading label="Loading posts..." />}>
        <TagResults params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TagResults({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const tag = decodeURIComponent((await params).tag).trim().toLowerCase();
  const page = pageParam((await searchParams).page);
  const path = `/tags/${encodeURIComponent(tag)}`;

  let data: Paginated<PostSummary>;
  try {
    data = await apiServer<Paginated<PostSummary>>(`${path}/posts?page=${page}&limit=10`);
  } catch {
    return <ErrorState message="Could not load the posts for this tag. Please try again later." />;
  }

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">#{tag}</h1>
        <p className="text-sm text-gray-500">
          {data.total} post{data.total === 1 ? '' : 's'}
        </p>
      </div>
      <PostList data={data} basePath={path} emptyTitle="No posts with this tag yet" emptyHint="Try another tag." />
    </>
  );
}