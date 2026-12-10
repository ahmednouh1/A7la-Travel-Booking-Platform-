import { ModeratorTabs } from './ModeratorTabs';

export default function HotelModeratorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[calc(100vw_-_4rem)] lg:max-w-6xl space-y-8 px-4 py-10 text-gray-900 dark:text-gray-100 sm:px-6">
      <header>
        <p className="text-base font-semibold tracking-wide text-blue-700 dark:text-blue-300">HOTEL MODERATOR</p>
        <h1 className="mt-2 text-3xl font-bold">Hotel dashboard</h1>
      </header>
      <ModeratorTabs />
      {children}
    </div>
  );
}
