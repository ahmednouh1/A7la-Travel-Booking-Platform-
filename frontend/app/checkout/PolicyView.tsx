import type { ReactNode } from 'react';

const HIDDEN_KEYS = new Set(['_id', 'id', '__v', 'hotelId', 'airlineId', 'createdAt', 'updatedAt']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function label(key: string): string {
  const spaced = key.replace(/([A-Z])/g, ' $1').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
}

function Value({ value }: { value: unknown }): ReactNode {
  if (value === null || value === undefined || value === '') {
    return <span className="text-gray-500">Not specified</span>;
  }
  if (typeof value === 'boolean') return <>{value ? 'Yes' : 'No'}</>;
  if (typeof value === 'number') return <>{value}</>;
  if (typeof value === 'string') return <>{ISO_DATE.test(value) ? formatDate(value) : value}</>;
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-gray-500">None</span>;
    return (
      <ul className="list-disc pl-5">
        {value.map((item, index) => (
          <li key={index}>
            <Value value={item} />
          </li>
        ))}
      </ul>
    );
  }
  return <Fields data={value as Record<string, unknown>} />;
}

function Fields({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([key]) => !HIDDEN_KEYS.has(key));
  if (entries.length === 0) return <span className="text-gray-500">Not specified</span>;
  return (
    <dl className="space-y-2">
      {entries.map(([key, value]) => (
        <div key={key}>
          <dt className="text-sm font-medium">{label(key)}</dt>
          <dd className="text-sm text-gray-700">
            <Value value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function PolicyView({ policies }: { policies: Record<string, unknown> }) {
  return (
    <section aria-label="Provider policies" className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-lg font-semibold">Policies</h2>
      <Fields data={policies} />
    </section>
  );
}