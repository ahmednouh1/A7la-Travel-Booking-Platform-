import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { apiServer } from '@/lib/api.server';
import type { PublicUser } from '@/lib/types';
import { Loading } from '@/components/Loading';
import { ErrorState } from '@/components/ErrorState';
import { ProfileForm } from './ProfileForm';
import { DeactivateAccount } from './DeactivateAccount';

export const metadata: Metadata = { title: 'My profile' };

// ACC-09 / ACC-11 / ACC-12: Dynamic SSR, the data belongs to the logged-in user.
export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-xl space-y-8">
      <h1 className="text-3xl font-bold tracking-tight">My profile</h1>
      <Suspense fallback={<Loading label="Loading your profile..." />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  await requireUser(); // guest -> /login

  let profile: PublicUser;
  try {
    profile = await apiServer<PublicUser>('/users/me');
  } catch {
    return <ErrorState message="Could not load your profile. Please try again." />;
  }

  return (
    <>
      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold">Personal information</h2>
        <ProfileForm profile={profile} />
      </section>

      <section className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="font-semibold">Password</h2>
          <p className="text-sm text-gray-500">Change the password you use to log in.</p>
        </div>
        <Link href="/profile/password" className="rounded-md border px-4 py-2 text-sm hover:bg-gray-100">
          Change password
        </Link>
      </section>

      {profile.role === 'USER' && (
        <section className="space-y-3 rounded-md border border-red-200 p-6">
          <h2 className="font-semibold text-red-700">Deactivate account</h2>
          <p className="text-sm text-gray-500">You will be logged out and will not be able to log in again.</p>
          <DeactivateAccount />
        </section>
      )}
    </>
  );
}
