import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Terms of service' };

// ACC-01: linked from the registration form
export default function TermsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 text-sm leading-6 text-gray-700">
      <h1 className="text-2xl font-semibold text-gray-900">Terms of service</h1>
      <p>A7la Travel is a student project (Software Project I, GIU). Bookings are made in Stripe test mode and no real money is charged.</p>
      <p>You are responsible for the accuracy of the traveler details you enter. Bookings follow the cancellation and baggage policies of each airline and hotel, which you accept before paying.</p>
      <p>Accounts that break these terms (for example by posting abusive content) can be suspended by an administrator.</p>
    </div>
  );
}
