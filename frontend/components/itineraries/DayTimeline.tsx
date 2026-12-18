import type { Day } from '@/lib/itinerary-types';
import { ActivityImageGallery } from '@/app/itineraries/ActivityImageGallery';

const CATEGORY: Record<string, { label: string; icon: string }> = {
  food: { label: 'Food', icon: '🍽️' },
  accommodation: { label: 'Accommodation', icon: '🛏️' },
  local_transport: { label: 'Local transport', icon: '🚕' },
  activities: { label: 'Activities', icon: '🎟️' },
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Day-by-day plan as a vertical timeline. Used by the owner's page and the public page. */
export function DayTimeline({ days, costsTitle = 'Estimated costs' }: { days: Day[]; costsTitle?: string }) {
  return (
    <ol className="relative space-y-6 before:absolute before:bottom-6 before:left-[1.4rem] before:top-6 before:w-0.5 before:bg-gradient-to-b before:from-blue-200 before:via-amber-200 before:to-blue-200">
      {days.map((day) => (
        <li key={day._id} className="relative flex gap-4 sm:gap-6">
          <div className="relative z-10 flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-gray-900 text-white shadow-md ring-4 ring-white">
            <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300">Day</span>
            <span className="-mt-0.5 text-lg font-extrabold leading-none">{day.dayNumber}</span>
          </div>

          <article className="min-w-0 flex-1 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">
                Day {day.dayNumber}: {day.city}
              </h2>
              <p className="text-sm font-medium text-gray-500">{formatDate(day.date)}</p>
            </header>
            {day.notes && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">📝 {day.notes}</p>}

            <section className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">Activities</h3>
              {day.activities.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">No activities planned.</p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {day.activities.map((activity) => (
                    <li key={activity._id} className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                      <div className="flex flex-wrap items-start gap-3">
                        {activity.startTime && (
                          <span className="rounded-md bg-blue-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                            {activity.startTime}
                            {activity.endTime ? `–${activity.endTime}` : ''}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900">{activity.title}</p>
                          {activity.location && <p className="text-sm text-gray-500">📍 {activity.location}</p>}
                          {activity.description && <p className="mt-1 text-sm text-gray-600">{activity.description}</p>}
                        </div>
                      </div>
                      <div className="mt-3 empty:hidden">
                        <ActivityImageGallery activityTitle={activity.title} images={activity.images} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {day.budgets.length > 0 && (
              <section className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">{costsTitle}</h3>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {day.budgets.map((entry) => {
                    const c = CATEGORY[entry.category] ?? { label: entry.category.replace('_', ' '), icon: '•' };
                    return (
                      <li key={entry._id} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm ring-1 ring-inset ring-gray-200" title={entry.description}>
                        <span aria-hidden="true">{c.icon}</span>
                        <span className="text-gray-600">{c.label}:</span>
                        <span className="font-semibold">
                          {entry.amount} {entry.currency}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </article>
        </li>
      ))}
    </ol>
  );
}
