import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy policy' };

// ACC-01: linked from the registration form
export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 text-sm leading-6 text-gray-700">
      <h1 className="text-2xl font-semibold text-gray-900">Privacy policy</h1>
      <p>We store the data you give us (name, email, optional phone number, bookings, itineraries and posts) only to run the platform.</p>
      <p>Passwords are stored as one-way hashes. Card details never reach our servers: payments are handled by Stripe.</p>
      <p>You can deactivate your account from your profile. Your reviews and comments then show as &ldquo;Deleted user&rdquo;.</p>
    </div>
  );
}
