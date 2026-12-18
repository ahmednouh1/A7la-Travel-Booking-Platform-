import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { formatDate, pageParam, type Paginated, type PostSummary } from '@/lib/blog';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { Pagination } from '@/components/Pagination';
import { DeletePostButton } from './DeletePostButton';

export const metadata: Metadata = { title: 'My posts' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// BLG-03: my posts including drafts. Dynamic SSR: personal data, loaded with the user's cookie on every request.
export default function MyPostsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">My posts</h1>
        <Link href="/blog/new" className="rounded-lg bg-blue-600 shadow-sm px-3 py-2 text-sm text-white hover:bg-blue-700">
          Write a post
        </Link>
      </div>
      <Suspense fallback={<Loading label="Loading your posts..." />}>
        <MyPosts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyPosts({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const page = pageParam((await searchParams).page);

  let data: Paginated<PostSummary>;
  try {
    data = await apiServer<Paginated<PostSummary>>(`/posts/mine?page=${page}&limit=10`);
  } catch {
    return <ErrorState message="Could not load your posts. Please try again later." />;
  }

  if (data.items.length === 0) {
    return (
      <EmptyState
        title="You have not written any posts yet"
        hint="Share your last trip with other travellers."
        action={
          <Link href="/blog/new" className="text-sm text-blue-600 hover:underline">
            Write your first post
          </Link>
        }
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs uppercase text-gray-500">
            <tr>
              <th className="p-3">Title</th>
              <th className="p-3">Status</th>
              <th className="p-3">Date</th>
              <th className="p-3">Likes</th>
              <th className="p-3">Comments</th>
              <th className="p-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((post) => (
              <tr key={post.id} className="border-b last:border-0">
                <td className="p-3">
                  <Link href={`/blog/${post.id}`} className="font-medium hover:underline">
                    {post.title}
                  </Link>
                </td>
                <td className="p-3">
                  <span
                    className={`rounded px-2 py-0.5 text-xs ${
                      post.status === 'PUBLISHED' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                    }`}
                  >
                    {post.status === 'PUBLISHED' ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="p-3 text-gray-500">{formatDate(post.publishedAt ?? post.createdAt)}</td>
                <td className="p-3">{post.likesCount}</td>
                <td className="p-3">{post.commentsCount}</td>
                <td className="p-3">
                  <div className="flex items-center justify-end gap-3">
                    <Link href={`/blog/${post.id}/edit`} className="text-sm text-blue-600 hover:underline">
                      Edit
                    </Link>
                    <DeletePostButton postId={post.id} authorId={user.userId} title={post.title} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={data.page} totalPages={data.pages} basePath="/blog/mine" />
    </>
  );
}