'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { apiClient } from '@/lib/api.client';
import { EmptyState } from '@/components/EmptyState';
import type {
  AdminModerator,
  CreateModeratorInput,
  ModeratorProviderOption,
  ModeratorRole,
} from '@/lib/admin-moderators';

const ROLE_LABEL: Record<ModeratorRole, string> = {
  AIRLINE_MOD: 'Airline moderator',
  HOTEL_MOD: 'Hotel moderator',
};

const inputClass =
  'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-600';

function providerLabel(p: ModeratorProviderOption) {
  const fallback = p.providerType === 'airline' ? 'Unnamed airline' : 'Unnamed hotel';
  return `${p.name ?? fallback} (${p.id.slice(-8)})`;
}

export function CreateModeratorForm({ providers }: { providers: ModeratorProviderOption[] }) {
  const [role, setRole] = useState<ModeratorRole>('AIRLINE_MOD');
  const [providerId, setProviderId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AdminModerator | null>(null);

  const providerType = role === 'AIRLINE_MOD' ? 'airline' : 'hotel';
  const options = providers.filter((p) => p.providerType === providerType);

  function reset() {
    setCreated(null);
    setEmail('');
    setPassword('');
    setFirstName('');
    setLastName('');
    setProviderId('');
    setError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const body: CreateModeratorInput = {
      email: email.trim(),
      password,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      role,
      assignedProviderId: providerId,
    };
    try {
      const result = await apiClient<AdminModerator>('/admin/moderators', {
        method: 'POST',
        body,
      });
      setCreated(result);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The moderator could not be created.');
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <div className="max-w-xl space-y-4 rounded-xl border bg-white p-6 text-gray-900">
        <h2 className="text-lg font-semibold">Moderator created</h2>
        <dl className="space-y-1 text-sm">
          <div><dt className="inline font-medium">Name: </dt><dd className="inline">{created.firstName} {created.lastName}</dd></div>
          <div><dt className="inline font-medium">Email: </dt><dd className="inline">{created.email}</dd></div>
          <div><dt className="inline font-medium">Role: </dt><dd className="inline">{ROLE_LABEL[created.role]}</dd></div>
          <div><dt className="inline font-medium">Status: </dt><dd className="inline">{created.status}</dd></div>
        </dl>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            Create another
          </button>
          <Link
            href="/admin/accounts"
            className="rounded-lg border px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
          >
            View accounts
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-4 rounded-xl border bg-white p-6 text-gray-900">
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          First name
          <input className={inputClass} value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
        </label>
        <label className="block text-sm font-medium">
          Last name
          <input className={inputClass} value={lastName} onChange={(e) => setLastName(e.target.value)} required />
        </label>
      </div>

      <label className="block text-sm font-medium">
        Email
        <input
          type="email"
          className={inputClass}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="off"
          required
        />
      </label>

      <label className="block text-sm font-medium">
        Temporary password
        <input
          type="password"
          className={inputClass}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          required
        />
        <span className="mt-1 block text-xs font-normal text-gray-600">
          The server checks the password rules and shows any problem here.
        </span>
      </label>

      <label className="block text-sm font-medium">
        Role
        <select
          className={inputClass}
          value={role}
          onChange={(e) => {
            setRole(e.target.value as ModeratorRole);
            setProviderId('');
          }}
        >
          <option value="AIRLINE_MOD">{ROLE_LABEL.AIRLINE_MOD}</option>
          <option value="HOTEL_MOD">{ROLE_LABEL.HOTEL_MOD}</option>
        </select>
      </label>

      {options.length === 0 ? (
        <EmptyState
          title={`No active ${providerType}s`}
          hint={`Reactivate or create a ${providerType} first, then come back.`}
        />
      ) : (
        <label className="block text-sm font-medium">
          {role === 'AIRLINE_MOD' ? 'Airline' : 'Hotel'}
          <select
            className={inputClass}
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            required
          >
            <option value="" disabled>
              Select a {providerType}…
            </option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {providerLabel(p)}
              </option>
            ))}
          </select>
        </label>
      )}

      <button
        type="submit"
        disabled={submitting || options.length === 0 || !providerId}
        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? 'Creating…' : 'Create moderator'}
      </button>
    </form>
  );
}