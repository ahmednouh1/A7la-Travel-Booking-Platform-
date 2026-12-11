import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-gray-100';

export const primaryButtonClass =
  'w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50';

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
