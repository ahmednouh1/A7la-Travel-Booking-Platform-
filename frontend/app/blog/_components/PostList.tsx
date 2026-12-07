import type { ReactNode } from 'react';
import type { Paginated, PostSummary } from '@/lib/blog';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { PostCard } from './PostCard';

type PostListProps = {
  data: Paginated<PostSummary>;
  basePath: string;
  query?: Record<string, string | undefined>;
  emptyTitle: string;
  emptyHint?: string;
  emptyAction?: ReactNode;
};

/** A page of posts + pagination, or a friendly empty state (GEN-04, GEN-05). */
export function PostList({ data, basePath, query, emptyTitle, emptyHint, emptyAction }: PostListProps) {
  if (data.items.length === 0) {
    return <EmptyState title={emptyTitle} hint={emptyHint} action={emptyAction} />;
  }
  return (
    <>
      <div className="space-y-4">
        {data.items.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <Pagination page={data.page} totalPages={data.pages} basePath={basePath} query={query} />
    </>
  );
}