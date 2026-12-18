import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Pagination } from '@/components/Pagination';
import type { AdminAccount, PaginatedAdminAccounts } from '@/lib/admin-types';
import { AccountFilters } from './AccountFilters';
import { AccountActions } from './AccountActions';
import { ResetPasswordButton } from '@/components/admin/ResetPasswordButton';

export const metadata: Metadata = { title: 'Accounts' };

const PAGE_SIZE = 10;
const FETCH_LIMIT = 100; // backend maximum per request
const MAX_REQUESTS = 50; // safety cap: at most 5,000 accounts

const ROLES = ['USER', 'ADMIN', 'AIRLINE_MOD', 'HOTEL_MOD'];
const STATUSES = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'];

type SearchParams = Promise<{ q?: string; role?: string; status?: string; page?: string }>;

/** The backend only supports page/limit/sort, so we load every page and filter here. */
async function fetchAllAccounts(): Promise<AdminAccount[]> {
  const first = await apiServer<PaginatedAdminAccounts>(`/admin/accounts?limit=${FETCH_LIMIT}&page=1`);
  const totalPages = Math.min(first.pages, MAX_REQUESTS);
  const rest = await Promise.all(
    Array.from({ length: Math.max(totalPages - 1, 0) }, (_, i) =>
      apiServer<PaginatedAdminAccounts>(`/admin/accounts?limit=${FETCH_LIMIT}&page=${i + 2}`),
    ),
  );
  return [first, ...rest].flatMap((p) => p.items);
}

export default async function AdminAccountsPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await requireUser(['ADMIN']);
  const params = await searchParams;

  const q = (params.q ?? '').trim();
  const role = ROLES.includes(params.role ?? '') ? params.role : undefined;
  const status = STATUSES.includes(params.status ?? '') ? params.status : undefined;

  let accounts: AdminAccount[];
  try {
    accounts = await fetchAllAccounts();
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Accounts</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Accounts could not be loaded.'} />
      </div>
    );
  }

  const needle = q.toLowerCase();
  const filtered = accounts.filter(
    (a) =>
      (!role || a.role === role) &&
      (!status || a.status === status) &&
      (!needle || `${a.firstName} ${a.lastName} ${a.email}`.toLowerCase().includes(needle)),
  );

  const totalPages = Math.max(Math.ceil(filtered.length / PAGE_SIZE), 1);
  const requested = Number.parseInt(params.page ?? '1', 10);
  const page = Math.min(Math.max(Number.isNaN(requested) ? 1 : requested, 1), totalPages);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Accounts</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {filtered.length} of {accounts.length} accounts
        </p>
      </header>

      <AccountFilters />

      {rows.length === 0 ? (
        <EmptyState title="No accounts match" hint="Try a different search or clear the filters." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white text-gray-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((account) => (
                <tr key={account.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    {account.firstName} {account.lastName}
                    {account.id === me.userId && <span className="ml-2 text-xs text-gray-500">(you)</span>}
                  </td>
                  <td className="px-4 py-3">{account.email}</td>
                  <td className="px-4 py-3">{account.role.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-800">{account.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <AccountActions account={account} isSelf={account.id === me.userId} />
                      {/* ACC-07a: admins set a temporary password (their own password is changed from /profile/password) */}
                      {account.id !== me.userId && <ResetPasswordButton userId={account.id} email={account.email} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} basePath="/admin/accounts" query={{ q, role, status }} />
    </div>
  );
}