import Link from 'next/link';
import { inputClass } from '@/components/FormField';

/**
 * BLG-09 search box. A normal HTML GET form: submitting it simply opens /blog?q=...&tag=...,
 * so it works without any client-side JavaScript and the URL can be shared or bookmarked.
 */
export function SearchForm({ q, tag }: { q?: string; tag?: string }) {
  return (
    <form action="/blog" method="GET" role="search" className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <label htmlFor="q" className="block text-sm font-medium">
          Search
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="Title, tag or author name" className={inputClass} />
      </div>
      <div className="w-44">
        <label htmlFor="tag" className="block text-sm font-medium">
          Tag
        </label>
        <input id="tag" name="tag" defaultValue={tag} placeholder="e.g. egypt" className={inputClass} />
      </div>
      <button type="submit" className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
        Search
      </button>
      {(q || tag) && (
        <Link href="/blog" className="px-2 py-2 text-sm text-gray-600 hover:underline">
          Clear
        </Link>
      )}
    </form>
  );
}