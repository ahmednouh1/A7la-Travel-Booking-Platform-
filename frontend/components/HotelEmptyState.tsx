import type { ReactNode } from 'react';

export function HotelEmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 p-8 text-center sm:p-10">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {hint && <p className="mx-auto mt-2 max-w-2xl text-sm text-gray-600">{hint}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
