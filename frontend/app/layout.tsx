import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Navbar } from '@/components/Navbar';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'A7la Travel', template: '%s | A7la Travel' },
  description: 'Plan itineraries, book flights and hotels, and share your trips.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Suspense fallback={<div className="h-14 border-b" />}>
          <Navbar />
        </Suspense>
        <main className="mx-auto max-w-6xl p-4">{children}</main>
      </body>
    </html>
  );
}
