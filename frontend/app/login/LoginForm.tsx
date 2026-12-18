'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { homeFor, safeNext } from '@/lib/roles';
import { emailSchema } from '@/lib/validation';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass, primaryButtonClass } from '@/components/FormField';
import { fullPageLoad } from '@/lib/full-page-load';

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password'),
});
type LoginValues = z.infer<typeof schema>;

export function LoginForm() {
  const next = safeNext(useSearchParams().get('next'));
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      // The backend sets the httpOnly cookie; we never touch the token in JavaScript.
      const user = await apiClient<{ role: string; mustChangePassword?: boolean }>('/auth/login', { method: 'POST', body: values });
      // ACC-07a / ACC-13: a temporary password must be changed before anything else
      // Full page load, not router.push: the browser's page cache may still hold redirects to /login from before login.
      fullPageLoad(user.mustChangePassword ? '/profile/password' : next ?? homeFor(user.role));
    } catch (error) {
      // 401 wrong email/password, 403 suspended / locked after 5 failed attempts (message comes from the backend)
      setServerError(error instanceof ApiError ? error.message : 'Cannot reach the server. Is the backend running?');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError && <ErrorState message={serverError} />}
      <FormField label="Email" htmlFor="email" error={errors.email?.message}>
        <input id="email" type="email" autoComplete="email" className={inputClass} {...register('email')} />
      </FormField>
      <FormField label="Password" htmlFor="password" error={errors.password?.message}>
        <input id="password" type="password" autoComplete="current-password" className={inputClass} {...register('password')} />
      </FormField>
      <div className="-mt-2 text-right">
        <Link href="/forgot-password" className="text-sm text-blue-600 hover:underline">Forgot password?</Link>
      </div>
      <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
        {isSubmitting ? 'Logging in...' : 'Log in'}
      </button>
    </form>
  );
}
