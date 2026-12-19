import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'A7la Travel', template: '%s | A7la Travel' },
  description: 'Plan itineraries, book flights and hotels, and share your trips.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // the script sets data-theme before the page is drawn, so React must not complain that it differs
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* dark mode: apply the saved choice before the first paint, so there is no white flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(localStorage.getItem('a7la-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}",
          }}
        />
      </head>
      <body>
        <div className="flex min-h-screen flex-col">
          <Suspense fallback={<div className="h-[61px] border-b border-gray-200" />}>
            <Navbar />
          </Suspense>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
          <footer className="border-t border-gray-200 bg-gray-50">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-gray-500">
              <p>© 2026 A7la Travel · Plan it. Book it. Share it.</p>
              <nav className="flex gap-4">
                <Link href="/terms" className="hover:text-gray-900">Terms of service</Link>
                <Link href="/privacy" className="hover:text-gray-900">Privacy policy</Link>
              </nav>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
