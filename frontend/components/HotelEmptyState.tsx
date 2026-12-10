import type { ReactNode } from 'react';

export function HotelEmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-600 bg-gray-900 p-8 text-center text-gray-100 sm:p-10">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      {hint && <p className="mx-auto mt-3 max-w-2xl text-base text-gray-200">{hint}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
