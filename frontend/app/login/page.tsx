import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { Loading } from '@/components/Loading';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Login' };

// ACC-04 / ACC-05: login page. The form is a Client Component (it needs browser interactivity).
export default function LoginPage() {
  return (
    <div className="mx-auto mt-10 max-w-sm space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back</h1>
        <p className="text-sm text-gray-500">Log in to book trips and manage your itineraries.</p>
      </div>
      {/* useSearchParams (for ?next=) must be inside Suspense */}
      <Suspense fallback={<Loading />}>
        <LoginForm />
      </Suspense>
      <p className="text-center text-sm text-gray-500">
        No account yet?{' '}
        <Link href="/register" className="text-blue-600 hover:underline">
          Register
        </Link>
      </p>
    </div>
  );
}
