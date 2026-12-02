import type { Metadata } from 'next';
import Link from 'next/link';
import { RegisterForm } from './RegisterForm';

export const metadata: Metadata = { title: 'Create an account' };

// ACC-01: registration page. Only travelers register here (admins are seeded, moderators are created by the admin).
export default function RegisterPage() {
  return (
    <div className="mx-auto mt-10 max-w-sm space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Create your account</h1>
        <p className="text-sm text-gray-500">Book flights and hotels, plan trips and share them.</p>
      </div>
      <RegisterForm />
      <p className="text-center text-sm text-gray-500">
        Already have an account?{' '}
        <Link href="/login" className="text-blue-600 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
