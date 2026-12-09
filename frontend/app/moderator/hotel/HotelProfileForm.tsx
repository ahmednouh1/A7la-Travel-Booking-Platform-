'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { parseList } from '@/lib/moderator-hotel-utils';
import type { Hotel } from '@/lib/hotels';
import { hotelFormInputCls, primaryBtn } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';
import { FormField } from '@/components/FormField';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters'),
  description: z.string().trim().min(10, 'At least 10 characters'),
  city: z.string().trim().min(1, 'Required'),
  address: z.string().trim().min(1, 'Required'),
  amenities: z.string(),
});
type Values = z.infer<typeof schema>;

export function HotelProfileForm({ hotel }: { hotel: Hotel }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: hotel.name, description: hotel.description, city: hotel.city, address: hotel.address, amenities: hotel.amenities.join(', ') },
  });

  async function onSubmit(values: Values) {
    setServerError(null);
    setSaved(false);
    try {
      const updated = await apiClient<Hotel>(`/hotels/${hotel._id}`, { method: 'PATCH', body: { ...values, amenities: parseList(values.amenities) } });
      reset({ ...values, amenities: updated.amenities.join(', ') });
      setSaved(true);
      router.refresh();
    } catch (e) {
      setServerError(e instanceof ApiError ? e.message : 'Could not save. Please try again.');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-3xl space-y-6 text-gray-900 dark:text-gray-100" noValidate>
      {serverError && <ErrorState message={serverError} />}
      {saved && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">Hotel profile saved.</p>}
      <FormField label="Name" htmlFor="name" error={errors.name?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><input className={hotelFormInputCls} id="name" {...register('name')} /></FormField>
      <FormField label="Description" htmlFor="description" error={errors.description?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><textarea rows={5} className={hotelFormInputCls} id="description" {...register('description')} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="City" htmlFor="city" error={errors.city?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><input className={hotelFormInputCls} id="city" {...register('city')} /></FormField>
        <FormField label="Address" htmlFor="address" error={errors.address?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><input className={hotelFormInputCls} id="address" {...register('address')} /></FormField>
      </div>
      <FormField label="Amenities (comma separated)" htmlFor="amenities" error={errors.amenities?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><input className={hotelFormInputCls} placeholder="WiFi, Pool, Parking" id="amenities" {...register('amenities')} /></FormField>
      <button type="submit" disabled={isSubmitting || !isDirty} className={primaryBtn}>{isSubmitting ? 'Saving...' : 'Save changes'}</button>
    </form>
  );
}
