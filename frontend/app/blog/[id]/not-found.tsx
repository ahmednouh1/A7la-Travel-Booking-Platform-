import Link from 'next/link';
import { EmptyState } from '@/components/EmptyState';

export default function PostNotFound() {
  return (
    <div className="mx-auto mt-10 max-w-xl">
      <EmptyState
        title="Post not found"
        hint="It may have been deleted, or it is not published yet."
        action={
          <Link href="/blog" className="text-sm text-blue-600 hover:underline">
            Back to the blog
          </Link>
        }
      />
    </div>
  );
}