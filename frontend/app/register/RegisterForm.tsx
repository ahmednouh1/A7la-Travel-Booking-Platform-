'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { emailSchema, nameSchema, passwordSchema } from '@/lib/validation';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass, primaryButtonClass } from '@/components/FormField';

const schema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
type RegisterValues = z.infer<typeof schema>;

export function RegisterForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(schema) });

  async function onSubmit(form: RegisterValues) {
    const values = { firstName: form.firstName, lastName: form.lastName, email: form.email, password: form.password };
    setServerError(null);
    try {
      await apiClient('/auth/register', { method: 'POST', body: values });
      // Registration does not log in, so we log in right away with the same credentials.
      await apiClient('/auth/login', { method: 'POST', body: { email: values.email, password: values.password } });
      router.push('/');
      router.refresh();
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
      <p className="-mt-2 text-xs text-gray-500">At least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
      <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <input id="confirmPassword" type="password" autoComplete="new-password" className={inputClass} {...register('confirmPassword')} />
      </FormField>
      <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
        {isSubmitting ? 'Creating account...' : 'Create account'}
      </button>
    </form>
  );
}
