import Link from 'next/link';

type PaginationProps = {
  page: number;
  totalPages: number;
  basePath: string;
  query?: Record<string, string | undefined>;
  variant?: 'default' | 'dark';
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

export function Pagination({ page, totalPages, basePath, query, variant = 'default' }: PaginationProps) {
  if (totalPages <= 1) return null;

  const current = Math.min(Math.max(page, 1), totalPages);
  const baseClass = variant === 'dark' ? 'min-h-11 rounded-md border px-4 py-2 text-base' : 'rounded-md border px-3 py-1.5 text-sm';
  const linkClass = variant === 'dark'
    ? `${baseClass} border-gray-500 bg-gray-900 text-gray-100 hover:bg-gray-800`
    : `${baseClass} border-gray-300 hover:bg-gray-50`;
  const disabledClass = variant === 'dark'
    ? `${baseClass} border-gray-700 text-gray-300`
    : `${baseClass} border-gray-200 text-gray-400`;
  const currentClass = `${baseClass} border-blue-600 bg-blue-600 text-white`;

  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-1">
      {current > 1 ? (
        <Link href={buildHref(basePath, query, current - 1)} className={linkClass}>
          Previous
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          Previous
        </span>
      )}

      {pageWindow(current, totalPages).map((item) =>
        typeof item === 'string' ? (
          <span key={item} className={variant === 'dark' ? 'px-2 text-base text-gray-300' : 'px-2 text-sm text-gray-400'}>
            ...
          </span>
        ) : item === current ? (
          <span key={item} aria-current="page" className={currentClass}>
            {item}
          </span>
        ) : (
          <Link
            key={item}
            href={buildHref(basePath, query, item)}
            className={linkClass}
          >
            {item}
          </Link>
        ),
      )}

      {current < totalPages ? (
        <Link href={buildHref(basePath, query, current + 1)} className={linkClass}>
          Next
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledClass}>
          Next
        </span>
      )}
    </nav>
  );
}
