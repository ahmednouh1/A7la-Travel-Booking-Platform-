import type { Metadata } from 'next';
import Link from 'next/link';
import { ChangePasswordForm } from './ChangePasswordForm';

export const metadata: Metadata = { title: 'Change password' };

// ACC-08. Guests are sent to /login by proxy.ts; the backend also requires a valid session.
export default function ChangePasswordPage() {
  return (
    <div className="mx-auto max-w-sm space-y-6">
      <div>
        <Link href="/profile" className="text-sm text-blue-600 hover:underline">
          &larr; Back to profile
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Change password</h1>
      </div>
      <ChangePasswordForm />
    </div>
  );
}
