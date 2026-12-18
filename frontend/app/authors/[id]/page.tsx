import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { formatDate, pageParam, type AuthorPage } from '@/lib/blog';
import { getAuthorPage } from '@/lib/blog.public';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { PostList } from '@/app/blog/_components/PostList';

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const isMongoId = (id: string) => /^[0-9a-fA-F]{24}$/.test(id);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const data = isMongoId(id) ? await getAuthorPage(id, 1).catch(() => null) : null;
  if (!data) return { title: 'Author' };
  return { title: data.author.name, description: `Travel posts by ${data.author.name}.` };
}

// BLG-12: public author page. ISR: getAuthorPage uses 'use cache', so it is the same cached page for every visitor.
export default function AuthorProfilePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <Link href="/blog" className="text-sm text-blue-600 hover:underline">
        &larr; All posts
      </Link>
      <Suspense fallback={<Loading label="Loading author..." />}>
        <AuthorContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AuthorContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  if (!isMongoId(id)) notFound();
  const page = pageParam((await searchParams).page);

  let data: AuthorPage | null;
  try {
    data = await getAuthorPage(id, page);
  } catch {
    return <ErrorState message="Could not load this author. Please try again later." />;
  }
  if (!data) notFound();

  return (
    <>
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{data.author.name}</h1>
        <p className="text-sm text-gray-500">Joined {formatDate(data.author.joinedAt)}</p>
      </header>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Published posts ({data.posts.total})</h2>
        <PostList data={data.posts} basePath={`/authors/${id}`} emptyTitle="No published posts yet" />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Public itineraries</h2>
        {data.itineraries.length === 0 ? (
          <EmptyState title="No public itineraries yet" />
        ) : (
          <ul className="space-y-2">
            {data.itineraries.map((itinerary) => (
              <li key={itinerary.id}>
                <Link href={`/itineraries/public/${itinerary.id}`} className="text-blue-600 hover:underline">
                  {itinerary.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}