'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';

const ROLES = [
  { value: 'USER', label: 'User' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'AIRLINE_MOD', label: 'Airline moderator' },
  { value: 'HOTEL_MOD', label: 'Hotel moderator' },
];

const STATUSES = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'DEACTIVATED', label: 'Deactivated' },
];

export function AccountFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [role, setRole] = useState(searchParams.get('role') ?? '');
  const [status, setStatus] = useState(searchParams.get('status') ?? '');

  const hasFilters = Boolean(searchParams.get('q') || searchParams.get('role') || searchParams.get('status'));

  function apply(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (role) params.set('role', role);
    if (status) params.set('status', status);
    // No `page` param: any change in filters goes back to page 1.
    const query = params.toString();
    router.push(query ? `/admin/accounts?${query}` : '/admin/accounts');
  }

  function clear() {
    setQ('');
    setRole('');
    setStatus('');
    router.push('/admin/accounts');
  }

  const fieldClass = 'rounded-md border border-gray-300 bg-transparent px-3 py-2 text-sm [&>option]:text-gray-900';

  return (
    <form onSubmit={apply} className="flex flex-wrap items-end gap-3" role="search" aria-label="Filter accounts">
      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600 dark:text-gray-400">
        Search
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or email"
          className={`${fieldClass} w-60`}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600 dark:text-gray-400">
        Role
        <select value={role} onChange={(e) => setRole(e.target.value)} className={fieldClass}>
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs font-medium text-gray-600 dark:text-gray-400">
        Status
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      <button type="submit" className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm text-white hover:bg-blue-700">
        Apply
      </button>
      {hasFilters && (
        <button type="button" onClick={clear} className="rounded-md border border-gray-300 px-4 py-2 text-sm">
          Clear
        </button>
      )}
    </form>
  );
}