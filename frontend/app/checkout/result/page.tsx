import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Loading } from '@/components/Loading';
import { ApiError } from '@/lib/api-error';
import { apiServer } from '@/lib/api.server';
import { requireUser } from '@/lib/auth';
import { OBJECT_ID, type PaymentResponse } from '@/lib/payment-types';
import { ResultView } from './ResultView';

export const metadata: Metadata = { title: 'Payment result' };

type SearchParams = Promise<{ paymentId?: string }>;

export default function ResultPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<Loading label="Checking your payment..." />}>
      <ResultData searchParams={searchParams} />
    </Suspense>
  );
}

async function ResultData({ searchParams }: { searchParams: SearchParams }) {
  await requireUser(['USER']);
  const { paymentId } = await searchParams;

  if (!paymentId || !OBJECT_ID.test(paymentId)) {
    return (
      <EmptyState
        title="No payment to show"
        hint="Start from checkout to make a payment."
        action={
          <Link href="/bookings/flights" className="text-blue-600 hover:underline">
            My bookings
          </Link>
        }
      />
    );
  }

  let payment: PaymentResponse;
  try {
    payment = await apiServer<PaymentResponse>(`/payments/${paymentId}`);
  } catch (cause) {
    const message =
      cause instanceof ApiError && cause.status === 404
        ? 'This payment was not found.'
        : cause instanceof Error
          ? cause.message
          : 'Could not load the payment.';
    return <ErrorState message={message} />;
  }
  return <ResultView initial={payment} />;
}