import Link from 'next/link';
import { formatDate, type PostSummary } from '@/lib/blog';

/** One post in a list. Server Component: no interactivity, so no JavaScript is sent for it. */
export function PostCard({ post }: { post: PostSummary }) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition hover:shadow-sm">
      <h2 className="text-lg font-semibold">
        <Link href={`/blog/${post.id}`} className="hover:underline">
          {post.title}
        </Link>
      </h2>
      <p className="mt-1 text-xs text-gray-500">
        {post.author.id ? (
          <Link href={`/authors/${post.author.id}`} className="hover:underline">
            {post.author.name}
          </Link>
        ) : (
          post.author.name
        )}
        {' · '}
        {formatDate(post.publishedAt ?? post.createdAt)}
      </p>
      <p className="mt-2 text-sm text-gray-700">{post.excerpt}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {post.tags.map((tag) => (
          <Link
            key={tag}
            href={`/tags/${encodeURIComponent(tag)}`}
            className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700 hover:bg-gray-200"
          >
            #{tag}
          </Link>
        ))}
        <span className="ml-auto text-gray-500">
          {post.likesCount} {post.likesCount === 1 ? 'like' : 'likes'} · {post.commentsCount}{' '}
          {post.commentsCount === 1 ? 'comment' : 'comments'}
        </span>
      </div>
    </article>
  );
}