'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { PublicUser } from '@/lib/types';
import { CURRENCIES, nameSchema, phoneSchema } from '@/lib/validation';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass } from '@/components/FormField';
import { EmailStatus } from './EmailStatus';

const schema = z.object({ firstName: nameSchema, lastName: nameSchema, phone: phoneSchema, preferredCurrency: z.enum(CURRENCIES) });
type ProfileValues = z.infer<typeof schema>;

const ROLE_LABELS: Record<string, string> = {
  USER: 'Traveler',
  ADMIN: 'Administrator',
  AIRLINE_MOD: 'Airline moderator',
  HOTEL_MOD: 'Hotel moderator',
};

export function ProfileForm({ profile }: { profile: PublicUser }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      firstName: profile.firstName,
      lastName: profile.lastName,
      phone: profile.phone ?? '',
      preferredCurrency: (profile.preferredCurrency ?? 'EGP') as ProfileValues['preferredCurrency'],
    },
  });

  async function onSubmit(values: ProfileValues) {
    setServerError(null);
    setSaved(false);
    try {
      const updated = await apiClient<PublicUser>('/users/me', { method: 'PATCH', body: values });
      reset({
        firstName: updated.firstName,
        lastName: updated.lastName,
        phone: updated.phone ?? '',
        preferredCurrency: (updated.preferredCurrency ?? 'EGP') as ProfileValues['preferredCurrency'],
      });
      setSaved(true);
      router.refresh();
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Could not save. Please try again.');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {serverError && <ErrorState message={serverError} />}
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-gray-500">Email</dt>
          <dd>
            {profile.email}
            <EmailStatus verified={profile.emailVerified !== false} />
          </dd>
        </div>
        <div>
          <dt className="text-gray-500">Account type</dt>
          <dd>{ROLE_LABELS[profile.role] ?? profile.role}</dd>
        </div>
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="First name" htmlFor="firstName" error={errors.firstName?.message}>
          <input id="firstName" className={inputClass} {...register('firstName')} />
        </FormField>
        <FormField label="Last name" htmlFor="lastName" error={errors.lastName?.message}>
          <input id="lastName" className={inputClass} {...register('lastName')} />
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Phone number (optional)" htmlFor="phone" error={errors.phone?.message}>
          <input id="phone" type="tel" autoComplete="tel" placeholder="+20 100 123 4567" className={inputClass} {...register('phone')} />
        </FormField>
        <FormField label="Preferred currency" htmlFor="preferredCurrency" error={errors.preferredCurrency?.message}>
          <select id="preferredCurrency" className={inputClass} {...register('preferredCurrency')}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </FormField>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={isSubmitting || !isDirty}
          className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </button>
        {saved && !isDirty && <span className="text-sm text-green-700">Saved</span>}
      </div>
    </form>
  );
}
