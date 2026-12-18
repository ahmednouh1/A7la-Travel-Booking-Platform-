import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import { ErrorState } from '@/components/ErrorState';
import type { AdminProviderList } from '@/lib/admin-provider-types';
import type { ModeratorProviderOption } from '@/lib/admin-moderators';
import { CreateModeratorForm } from './CreateModeratorForm';

export const metadata: Metadata = { title: 'Create moderator' };

export default async function NewModeratorPage() {
  await requireUser(['ADMIN']);

  let data: AdminProviderList;
  try {
    data = await apiServer<AdminProviderList>('/admin/providers');
  } catch (error) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Create moderator</h1>
        <ErrorState message={error instanceof Error ? error.message : 'Providers could not be loaded.'} />
      </div>
    );
  }

  const providers: ModeratorProviderOption[] = data.items
    .filter((p) => p.isActive)
    .map((p) => ({ id: p.id, providerType: p.providerType, name: p.name ?? null }));

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">ADMIN</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Create moderator</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Creates an active airline or hotel moderator linked to one provider.
        </p>
      </header>
      <CreateModeratorForm providers={providers} />
    </div>
  );
}