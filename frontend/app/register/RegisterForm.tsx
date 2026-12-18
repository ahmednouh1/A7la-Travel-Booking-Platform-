'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { emailSchema, nameSchema, passwordSchema } from '@/lib/validation';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass, primaryButtonClass } from '@/components/FormField';
import { fullPageLoad } from '@/lib/full-page-load';

const schema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.boolean().refine((v) => v, 'You must accept the terms of service and privacy policy'),
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
type RegisterValues = z.infer<typeof schema>;

export function RegisterForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(schema) });

  async function onSubmit(form: RegisterValues) {
    const values = { firstName: form.firstName, lastName: form.lastName, email: form.email, password: form.password, acceptTerms: form.acceptTerms };
    setServerError(null);
    try {
      await apiClient('/auth/register', { method: 'POST', body: values });
      // Registration does not log in, so we log in right away with the same credentials.
      await apiClient('/auth/login', { method: 'POST', body: { email: values.email, password: values.password } });
      fullPageLoad('/'); // full page load so cached guest redirects are dropped
    } catch (error) {
      // e.g. 409 "Email is already registered"
      setServerError(error instanceof ApiError ? error.message : 'Cannot reach the server. Is the backend running?');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError && <ErrorState message={serverError} />}
      <div className="grid grid-cols-2 gap-3">
        <FormField label="First name" htmlFor="firstName" error={errors.firstName?.message}>
          <input id="firstName" autoComplete="given-name" className={inputClass} {...register('firstName')} />
        </FormField>
        <FormField label="Last name" htmlFor="lastName" error={errors.lastName?.message}>
          <input id="lastName" autoComplete="family-name" className={inputClass} {...register('lastName')} />
        </FormField>
      </div>
      <FormField label="Email" htmlFor="email" error={errors.email?.message}>
        <input id="email" type="email" autoComplete="email" className={inputClass} {...register('email')} />
      </FormField>
      <FormField label="Password" htmlFor="password" error={errors.password?.message}>
        <input id="password" type="password" autoComplete="new-password" className={inputClass} {...register('password')} />
      </FormField>
      <p className="-mt-2 text-xs text-gray-500">At least 8 characters, with at least one letter and one number.</p>
      <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <input id="confirmPassword" type="password" autoComplete="new-password" className={inputClass} {...register('confirmPassword')} />
      </FormField>
      <div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" {...register('acceptTerms')} />
          <span>
            I accept the{' '}
            <Link href="/terms" target="_blank" className="text-blue-600 hover:underline">terms of service</Link> and the{' '}
            <Link href="/privacy" target="_blank" className="text-blue-600 hover:underline">privacy policy</Link>.
          </span>
        </label>
        {errors.acceptTerms && <p className="mt-1 text-sm text-red-600">{errors.acceptTerms.message}</p>}
      </div>
      <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
        {isSubmitting ? 'Creating account...' : 'Create account'}
      </button>
    </form>
  );
}
