'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { parseList } from '@/lib/moderator-hotel-utils';
import { hotelFormInputCls, primaryBtn, type HotelPolicy } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';
import { FormField } from '@/components/FormField';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const schema = z.object({
  checkInTime: time,
  checkOutTime: time,
  cancellationPolicy: z.string().trim().min(5, 'At least 5 characters'),
  refundPolicy: z.string().trim().min(5, 'At least 5 characters'),
  houseRules: z.string(),
});
type Values = z.infer<typeof schema>;

export function PolicyForm({ hotelId, policy }: { hotelId: string; policy: HotelPolicy | null }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting, isDirty } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      checkInTime: policy?.checkInTime ?? '14:00',
      checkOutTime: policy?.checkOutTime ?? '12:00',
      cancellationPolicy: policy?.cancellationPolicy ?? 'Free cancellation up to 24 hours before check-in.',
      refundPolicy: policy?.refundPolicy ?? 'Refunds are subject to the cancellation policy.',
      houseRules: (policy?.houseRules ?? []).join('\n'),
    },
  });

  async function onSubmit(values: Values) {
    setServerError(null);
    setSaved(false);
    try {
      await apiClient(`/hotels/${hotelId}/policies`, { method: 'PUT', body: { ...values, houseRules: parseList(values.houseRules, /\n/) } });
      reset(values);
      setSaved(true);
      router.refresh();
    } catch (e) {
      setServerError(e instanceof ApiError ? e.message : 'Could not save the policies.');
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="max-w-3xl space-y-6 text-gray-900 dark:text-gray-100">
      {!policy && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">No policies saved yet. The values below are defaults: save to publish them.</p>}
      {serverError && <ErrorState message={serverError} />}
      {saved && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">Policies saved.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Check-in time" htmlFor="checkInTime" error={errors.checkInTime?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><input id="checkInTime" type="time" className={hotelFormInputCls} {...register('checkInTime')} /></FormField>
        <FormField label="Check-out time" htmlFor="checkOutTime" error={errors.checkOutTime?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><input id="checkOutTime" type="time" className={hotelFormInputCls} {...register('checkOutTime')} /></FormField>
      </div>
      <FormField label="Cancellation policy" htmlFor="cancellationPolicy" error={errors.cancellationPolicy?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><textarea id="cancellationPolicy" rows={4} className={hotelFormInputCls} {...register('cancellationPolicy')} /></FormField>
      <FormField label="Refund policy" htmlFor="refundPolicy" error={errors.refundPolicy?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><textarea id="refundPolicy" rows={4} className={hotelFormInputCls} {...register('refundPolicy')} /></FormField>
      <FormField label="House rules (one per line)" htmlFor="houseRules" error={errors.houseRules?.message} labelClassName="text-base text-gray-900 dark:text-gray-100"><textarea id="houseRules" rows={5} className={hotelFormInputCls} {...register('houseRules')} /></FormField>
      <button type="submit" disabled={isSubmitting || (!isDirty && Boolean(policy))} className={primaryBtn}>{isSubmitting ? 'Saving...' : 'Save policies'}</button>
    </form>
  );
}
