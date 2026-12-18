import type { ReactNode } from "react";

/** Shared page title block: small coloured eyebrow, big title, optional text and action. */
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-gray-900">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm text-gray-600">{description}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}
