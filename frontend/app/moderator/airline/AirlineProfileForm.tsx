'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { Airline } from '@/lib/flights';
import { ErrorState } from '@/components/ErrorState';
import { FormField, inputClass } from '@/components/FormField';

// Same rules as the backend UpdateAirlineDto
const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  code: z.string().trim().regex(/^[A-Za-z0-9]{2,3}$/, '2 or 3 letters / digits, e.g. MS'),
  country: z.string().trim().max(80),
  description: z.string().trim().max(1000),
  logoUrl: z.union([z.literal(''), z.string().trim().url('Enter a full URL starting with https://')]),
});
type Values = z.infer<typeof schema>;

export function AirlineProfileForm({ airline }: { airline: Airline }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: airline.name,
      code: airline.code,
      country: airline.country ?? '',
      description: airline.description ?? '',
      logoUrl: airline.logoUrl ?? '',
    },
  });

  async function onSubmit(values: Values) {
    setError(null);
    setSaved(false);
    try {
      await apiClient(`/airlines/${airline._id}`, { method: 'PATCH', body: { ...values, code: values.code.toUpperCase() } });
      reset(values);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save.');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm" noValidate>
      {error && <ErrorState message={error} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <FormField label="Airline name" htmlFor="name" error={errors.name?.message}>
            <input id="name" className={inputClass} {...register('name')} />
          </FormField>
        </div>
        <FormField label="Code" htmlFor="code" error={errors.code?.message}>
          <input id="code" className={`${inputClass} uppercase`} maxLength={3} {...register('code')} />
        </FormField>
      </div>
      <FormField label="Country" htmlFor="country" error={errors.country?.message}>
        <input id="country" className={inputClass} {...register('country')} />
      </FormField>
      <FormField label="Description" htmlFor="description" error={errors.description?.message}>
        <textarea id="description" rows={3} className={inputClass} {...register('description')} />
      </FormField>
      <FormField label="Logo URL" htmlFor="logoUrl" error={errors.logoUrl?.message}>
        <input id="logoUrl" className={inputClass} placeholder="https://..." {...register('logoUrl')} />
      </FormField>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={isSubmitting || !isDirty} className="rounded-lg bg-blue-600 shadow-sm px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {isSubmitting ? 'Saving...' : 'Save changes'}
        </button>
        {saved && !isDirty && <span className="text-sm text-green-700">Saved</span>}
      </div>
    </form>
  );
}
