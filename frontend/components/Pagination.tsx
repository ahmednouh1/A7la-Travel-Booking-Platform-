import Link from 'next/link';

type PaginationProps = {
  page: number;
  totalPages: number;
  basePath: string;
  query?: Record<string, string | undefined>;
};

function buildHref(basePath: string, query: PaginationProps['query'], page: number) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.set(key, value);
  }
  params.set('page', String(page));
  return `${basePath}?${params.toString()}`;
}

function pageWindow(page: number, totalPages: number): (number | 'gap-start' | 'gap-end')[] {
  const items: (number | 'gap-start' | 'gap-end')[] = [];
  const start = Math.max(2, page - 1);
  const end = Math.min(totalPages - 1, page + 1);

  items.push(1);
  if (start > 2) items.push('gap-start');
  for (let i = start; i <= end; i++) items.push(i);
  if (end < totalPages - 1) items.push('gap-end');
  if (totalPages > 1) items.push(totalPages);
  return items;
}

const baseClass = 'rounded-md border px-3 py-1.5 text-sm';

export function Pagination({ page, totalPages, basePath, query }: PaginationProps) {
  if (totalPages <= 1) return null;

  const current = Math.min(Math.max(page, 1), totalPages);

  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-1">
      {current > 1 ? (
        <Link href={buildHref(basePath, query, current - 1)} className={`${baseClass} border-gray-300 hover:bg-gray-50`}>
          Previous
        </Link>
      ) : (
        <span aria-disabled="true" className={`${baseClass} border-gray-200 text-gray-400`}>
          Previous
        </span>
      )}

      {pageWindow(current, totalPages).map((item) =>
        typeof item === 'string' ? (
          <span key={item} className="px-2 text-sm text-gray-400">
            ...
          </span>
        ) : item === current ? (
          <span key={item} aria-current="page" className={`${baseClass} border-blue-600 bg-blue-600 text-white`}>
            {item}
          </span>
        ) : (
          <Link
            key={item}
            href={buildHref(basePath, query, item)}
            className={`${baseClass} border-gray-300 hover:bg-gray-50`}
          >
            {item}
          </Link>
        ),
      )}

      {current < totalPages ? (
        <Link href={buildHref(basePath, query, current + 1)} className={`${baseClass} border-gray-300 hover:bg-gray-50`}>
          Next
        </Link>
      ) : (
        <span aria-disabled="true" className={`${baseClass} border-gray-200 text-gray-400`}>
          Next
        </span>
      )}
    </nav>
  );
}