import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { ApiError } from '@/lib/api-error';
import { apiServer } from '@/lib/api.server';
import { requireUser } from '@/lib/auth';
import { OBJECT_ID, bookingPath, isBookingType, type PolicyResponse } from '@/lib/payment-types';
import { CheckoutForm } from './CheckoutForm';
import { PolicyView } from './PolicyView';

export const metadata: Metadata = { title: 'Checkout' };

type SearchParams = Promise<{ type?: string; bookingId?: string }>;

export default function CheckoutPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading label="Loading checkout..." />}>
      <CheckoutData searchParams={searchParams} />
    </Suspense>
  );
}

async function CheckoutData({ searchParams }: { searchParams: SearchParams }) {
  await requireUser(['USER']);
  const { type, bookingId } = await searchParams;

  if (!isBookingType(type) || !bookingId || !OBJECT_ID.test(bookingId)) {
    return (
      <EmptyState
        title="Nothing to pay for"
        hint="Open checkout from one of your bookings."
        action={
          <Link href="/bookings/flights" className="text-blue-600 hover:underline">
            My bookings
          </Link>
        }
      />
    );
  }

  let data: PolicyResponse;
  try {
    data = await apiServer<PolicyResponse>(`/bookings/${type}/${bookingId}/policies`);
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 404) {
      return <ErrorState message="This booking was not found." />;
    }
    return <ErrorState message={cause instanceof Error ? cause.message : 'Could not load the checkout.'} />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Checkout</h1>
        <p className="text-sm text-gray-600">
          Review the {type} policies, accept them, then pay in Stripe test mode.
        </p>
      </header>
      <PolicyView policies={data.policies} />
      <CheckoutForm type={type} bookingId={bookingId} alreadyAccepted={data.accepted} />
      <p className="text-sm">
        <Link href={bookingPath(type, bookingId)} className="text-blue-600 hover:underline">
          Back to my booking
        </Link>
      </p>
    </div>
  );
}