import type { Metadata } from 'next';
import { Favourite } from '@/components/favourites/Favourite';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { apiServer } from '@/lib/api.server';
import { ApiError } from '@/lib/api-error';
import { formatDate, imageSrc, type PostPage } from '@/lib/blog';
import { getPublicPost } from '@/lib/blog.public';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { PostInteractions } from './PostInteractions';

type Params = Promise<{ id: string }>;

const isMongoId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

// SEO metadata (title, description, Open Graph) from the cached public post.
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const post = isMongoId(id) ? await getPublicPost(id).catch(() => null) : null;
  if (!post) return { title: 'Blog post' };
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: 'article',
      publishedTime: post.publishedAt ?? undefined,
      authors: [post.author.name],
      tags: post.tags,
      images: post.images[0] ? [imageSrc(post.images[0].url)] : undefined,
    },
  };
}

// BLG-02: post page. ISR: the published post comes from the 'use cache' function getPublicPost,
// so it is rendered once and served to every visitor, then refreshed in the background.
export default function PostPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/blog" className="text-sm text-blue-600 hover:underline">
        &larr; All posts
      </Link>
      <Suspense fallback={<Loading label="Loading post..." />}>
        <PostContent params={params} />
      </Suspense>
    </div>
  );
}

async function PostContent({ params }: { params: Params }) {
  const { id } = await params;
  if (!isMongoId(id)) notFound();

  let post: PostPage | null;
  try {
    post = await getPublicPost(id);
  } catch {
    return <ErrorState message="Could not load this post. Please try again later." />;
  }
  if (post) return <PostView post={post} />;

  // Not public: it may be the author's draft or a post hidden by an admin (GEN-10).
  // That version is personal, so it is fetched with the user's cookie and never cached.
  return (
    <Suspense fallback={<Loading label="Loading post..." />}>
      <PrivatePost id={id} />
    </Suspense>
  );
}

async function PrivatePost({ id }: { id: string }) {
  let post: PostPage;
  try {
    post = await apiServer<PostPage>(`/posts/${id}`);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
    return <ErrorState message="Could not load this post. Please try again later." />;
  }
  return <PostView post={post} />;
}

function PostView({ post }: { post: PostPage }) {
  const published = post.status === 'PUBLISHED';
  return (
    <article className="space-y-6">
      <header className="space-y-2">
        {(!published || post.isHidden) && (
          <div className="flex gap-2 text-xs">
            {!published && <span className="rounded bg-yellow-100 px-2 py-0.5 text-yellow-800">Draft: only you can see it</span>}
            {post.isHidden && <span className="rounded bg-red-100 px-2 py-0.5 text-red-800">Hidden by an administrator</span>}
          </div>
        )}
        <h1 className="text-3xl font-semibold">{post.title}</h1>
        <p className="text-sm text-gray-500">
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
        {post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs">
            {post.tags.map((tag) => (
              <Link
                key={tag}
                href={`/tags/${encodeURIComponent(tag)}`}
                className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700 hover:bg-gray-200"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}
        {published && !post.isHidden && <Favourite targetType="POST" targetId={post.id} />}
      </header>

      {post.images.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {post.images.map((image) => (
            // Plain <img>: the images are served by our backend, not by Next.js's image optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img key={image.id} src={imageSrc(image.url)} alt={post.title} className="w-full rounded-md object-cover" />
          ))}
        </div>
      )}

      {/* whitespace-pre-wrap keeps the author's line breaks; React escapes the text, so no HTML injection */}
      <div className="whitespace-pre-wrap leading-7">{post.body}</div>

      {post.itinerary && (
        // BLG-13 (optional): the itinerary the author attached to this post
        <Link
          href={`/itineraries/public/${post.itinerary.id}`}
          className="block rounded-lg border border-blue-200 bg-blue-50 p-4 text-gray-900 hover:border-blue-400"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Itinerary from this trip</p>
          <p className="mt-1 text-lg font-semibold">{post.itinerary.title}</p>
          <p className="text-sm text-gray-600">
            {post.itinerary.country} · {post.itinerary.daysCount} day{post.itinerary.daysCount === 1 ? '' : 's'} · starts{' '}
            {formatDate(post.itinerary.startDate)}
          </p>
          <p className="mt-2 text-sm font-medium text-blue-700">View the full itinerary &rarr;</p>
        </Link>
      )}

      <PostInteractions
        postId={post.id}
        authorId={post.author.id}
        published={published && !post.isHidden}
        initialLikes={post.likesCount}
        initialComments={post.comments}
      />
    </article>
  );
}