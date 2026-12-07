'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import type { Day, Itinerary } from '@/lib/itinerary-types';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { inputClass } from '@/components/FormField';
import { BudgetPlanner } from './BudgetPlanner';
import { ActivityImages } from './ActivityImages';
import { FlightSearch } from './FlightSearch';
import { HotelSearch } from './HotelSearch';
import { BookingAttachment } from './BookingAttachment';

const smallButton = 'rounded-md border px-3 py-1 text-sm hover:bg-gray-100 hover:text-black disabled:opacity-40';
const primary = 'rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50';

/** What the user asked to delete, waiting for confirmation. */
type Pending = { title: string; message: string; path: string } | null;

const formText = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

export function ItineraryEditor({ trip }: { trip: Itinerary }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  /** One place for: busy flag, error message, and refreshing the server data. */
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  /** Builds a submit handler: read the form, call the API, then clear the form. */
  const submit =
    (send: (form: FormData) => Promise<unknown>) => (event: React.SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const formElement = event.currentTarget;
      void run(async () => {
        await send(new FormData(formElement));
        formElement.reset();
      });
    };

  const saveSettings = submit((form) =>
    apiClient(`/itineraries/${trip._id}`, {
      method: 'PATCH',
      body: {
        title: formText(form, 'title'),
        country: formText(form, 'country'),
        startDate: formText(form, 'startDate'),
        isPublic: form.get('isPublic') === 'on',
      },
    }),
  );

  const addDay = submit((form) =>
    apiClient(`/itineraries/${trip._id}/days`, { method: 'POST', body: { city: formText(form, 'city') } }),
  );

  const addActivity = (dayId: string) =>
    submit((form) =>
      apiClient(`/itineraries/${trip._id}/days/${dayId}/activities`, {
        method: 'POST',
        body: {
          title: formText(form, 'title'),
          ...(formText(form, 'startTime') && { startTime: formText(form, 'startTime') }),
        },
      }),
    );

  /** Swap a day with its neighbour, then send the full new order. */
  function move(index: number, direction: -1 | 1) {
    const ids = trip.days.map((day) => day._id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    void run(() => apiClient(`/itineraries/${trip._id}/days/reorder`, { method: 'PATCH', body: { dayIds: ids } }));
  }

  function confirmDelete() {
    if (!pending) return;
    const { path } = pending;
    void run(() => apiClient(path, { method: 'DELETE' })).then(() => setPending(null));
  }

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Edit: {trip.title}</h1>
        <Link href={`/itineraries/${trip._id}`} className={smallButton}>
          Done
        </Link>
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <form key={trip.title + trip.startDate} onSubmit={saveSettings} className="space-y-3 rounded-md border p-4">
        <h2 className="font-semibold">Settings</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <input name="title" defaultValue={trip.title} required maxLength={120} aria-label="Title" className={inputClass} />
          <input name="country" defaultValue={trip.country} required maxLength={80} aria-label="Country" className={inputClass} />
          <input
            name="startDate"
            type="date"
            defaultValue={trip.startDate.slice(0, 10)}
            required
            aria-label="Start date"
            className={inputClass}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input name="isPublic" type="checkbox" defaultChecked={trip.isPublic} /> Public (anyone can view and clone it)
        </label>
        <button disabled={busy} className={primary}>
          Save settings
        </button>
      </form>

      <section className="space-y-4">
        <h2 className="font-semibold">Days</h2>

        <form onSubmit={addDay} className="flex gap-3">
          <input name="city" required maxLength={80} placeholder="City for the new day" aria-label="City" className={inputClass} />
          <button disabled={busy} className={`${primary} whitespace-nowrap`}>
            Add day
          </button>
        </form>

        {trip.days.length === 0 && <p className="text-sm text-gray-500">No days yet. Add your first one above.</p>}

        {trip.days.map((day, index) => (
          <DayEditor
            key={day._id}
            day={day}
            busy={busy}
            canMoveUp={index > 0}
            canMoveDown={index < trip.days.length - 1}
            onMove={(direction) => move(index, direction)}
            onAddActivity={addActivity(day._id)}
            onAskDelete={(title, message, path) => setPending({ title, message, path })}
            tripId={trip._id}
          />
        ))}
      </section>

      <BudgetPlanner itineraryId={trip._id} days={trip.days} />
      <BookingAttachment itineraryId={trip._id} days={trip.days} attachedBookings={trip.bookings} />

      <section className="space-y-4 border-t pt-6">
        <h2 className="text-xl font-semibold">Search from your itinerary</h2>
        <HotelSearch itineraryId={trip._id} days={trip.days} startDate={trip.startDate} />
        <FlightSearch itineraryId={trip._id} defaultDate={(trip.days[0]?.date ?? trip.startDate).slice(0, 10)} />
      </section>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ''}
        message={pending?.message ?? ''}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={confirmDelete}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}

type DayEditorProps = {
  day: Day;
  tripId: string;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  onAddActivity: (event: React.SyntheticEvent<HTMLFormElement>) => void;
  onAskDelete: (title: string, message: string, path: string) => void;
};

function DayEditor({ day, tripId, busy, canMoveUp, canMoveDown, onMove, onAddActivity, onAskDelete }: DayEditorProps) {
  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          Day {day.dayNumber}: {day.city}{' '}
          <span className="text-sm font-normal text-gray-500">
            {new Date(day.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}
          </span>
        </h3>
        <div className="flex gap-2">
          <button disabled={busy || !canMoveUp} onClick={() => onMove(-1)} className={smallButton} aria-label="Move day up">
            Up
          </button>
          <button disabled={busy || !canMoveDown} onClick={() => onMove(1)} className={smallButton} aria-label="Move day down">
            Down
          </button>
          <button
            disabled={busy}
            onClick={() =>
              onAskDelete(
                `Delete day ${day.dayNumber}?`,
                'Its activities and budget entries are deleted too, and the later days move up.',
                `/itineraries/${tripId}/days/${day._id}`,
              )
            }
            className={`${smallButton} text-red-600`}
          >
            Delete
          </button>
        </div>
      </div>

      <ul className="space-y-1 text-sm">
        {day.activities.length === 0 && <li className="text-gray-500">No activities yet.</li>}
        {day.activities.map((activity) => (
          <li key={activity._id} className="space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between gap-2">
              <span>
                {activity.startTime && `${activity.startTime} `}
                {activity.title}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAskDelete(`Delete "${activity.title}"?`, 'This activity will be removed.', `/activities/${activity._id}`)}
                className={`${smallButton} text-red-600`}
              >
                Delete
              </button>
            </div>
            <ActivityImages activityId={activity._id} images={activity.images} />
          </li>
        ))}
      </ul>

      <form onSubmit={onAddActivity} className="flex flex-wrap gap-2">
        <input name="title" required maxLength={120} placeholder="New activity" aria-label="Activity title" className={`${inputClass} flex-1`} />
        <input name="startTime" type="time" aria-label="Start time" className={`${inputClass} w-32`} />
        <button disabled={busy} className={primary}>
          Add
        </button>
      </form>
    </div>
  );
}
