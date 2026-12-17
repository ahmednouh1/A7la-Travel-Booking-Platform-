'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { passwordSchema } from '@/lib/validation';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass, primaryButtonClass } from '@/components/FormField';
import { homeFor } from '@/lib/roles';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })
  .refine((v) => v.newPassword !== v.currentPassword, { message: 'Choose a different password', path: ['newPassword'] });
type PasswordValues = z.infer<typeof schema>;

export function ChangePasswordForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const router = useRouter();
  // ACC-07a / ACC-13: after an admin reset (or a new moderator account) the password is temporary
  const [required, setRequired] = useState<{ role: string } | null>(null);
  useEffect(() => {
    apiClient<{ role: string; mustChangePassword?: boolean }>('/auth/me')
      .then((me) => (me.mustChangePassword ? setRequired({ role: me.role }) : null))
      .catch(() => null);
  }, []);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({ resolver: zodResolver(schema) });

  async function onSubmit({ currentPassword, newPassword }: PasswordValues) {
    setServerError(null);
    setDone(false);
    try {
      await apiClient('/auth/change-password', { method: 'PATCH', body: { currentPassword, newPassword } });
      reset();
      setDone(true);
      if (required) {
        router.push(homeFor(required.role)); // everything else is unlocked now
        router.refresh();
      }
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Could not change the password.');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {required && !done && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          You are using a temporary password. Choose your own password to continue.
        </p>
      )}
      {serverError && <ErrorState message={serverError} />}
      {done && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-700">
          Password changed successfully.
        </p>
      )}
      <FormField label="Current password" htmlFor="currentPassword" error={errors.currentPassword?.message}>
        <input id="currentPassword" type="password" autoComplete="current-password" className={inputClass} {...register('currentPassword')} />
      </FormField>
      <FormField label="New password" htmlFor="newPassword" error={errors.newPassword?.message}>
        <input id="newPassword" type="password" autoComplete="new-password" className={inputClass} {...register('newPassword')} />
      </FormField>
      <FormField label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
        <input id="confirmPassword" type="password" autoComplete="new-password" className={inputClass} {...register('confirmPassword')} />
      </FormField>
      <button type="submit" disabled={isSubmitting} className={primaryButtonClass}>
        {isSubmitting ? 'Saving...' : 'Change password'}
      </button>
    </form>
  );
}
