import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:bg-gray-50 disabled:text-gray-500';

export const primaryButtonClass =
  'w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:ring-4 focus-visible:ring-blue-100 disabled:opacity-50';

/** Label + input + error message, so every form looks the same. */
export function FormField({ label, htmlFor, error, children, labelClassName = '' }: { label: string; htmlFor: string; error?: string; children: ReactNode; labelClassName?: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className={`block text-sm font-medium ${labelClassName}`}>
        {label}
      </label>
      {children}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
