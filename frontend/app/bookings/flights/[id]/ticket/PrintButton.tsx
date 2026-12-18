'use client';

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-lg bg-blue-700 shadow-sm px-4 py-2 text-sm font-medium text-white">Print ticket</button>;
}
