'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { parseList } from '@/lib/moderator-hotel-utils';
import { hotelFormInputCls, money, primaryBtn, secondaryBtn, type Room } from '@/lib/hotels';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { HotelEmptyState } from '@/components/HotelEmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FormField } from '@/components/FormField';

const schema = z.object({
  roomNumber: z.string().trim().min(1, 'Required'),
  roomType: z.string().trim().min(1, 'Required'),
  capacity: z.number({ error: 'Enter a number' }).int('Whole number').min(1, 'At least 1'),
  pricePerNight: z.number({ error: 'Enter a number' }).min(0, 'Cannot be negative'),
  amenities: z.string(),
});
type Values = z.infer<typeof schema>;

function RoomForm({ hotelId, room, onDone }: { hotelId: string; room?: Room; onDone: () => void }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: room
      ? { roomNumber: room.roomNumber, roomType: room.roomType, capacity: room.capacity, pricePerNight: room.pricePerNight, amenities: room.amenities.join(', ') }
      : { roomNumber: '', roomType: '', capacity: 2, pricePerNight: 100, amenities: '' },
  });

  async function onSubmit(values: Values) {
    setError(null);
    const body = { ...values, amenities: parseList(values.amenities) };
    try {
      if (room) await apiClient(`/hotels/${hotelId}/rooms/${room._id}`, { method: 'PATCH', body });
      else await apiClient(`/hotels/${hotelId}/rooms`, { method: 'POST', body });
      router.refresh();
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the room.');
    }
  }

  const id = room?._id ?? 'new';
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6 rounded-xl border bg-gray-50 p-6 text-gray-900">
      <h3 className="text-xl font-semibold">{room ? `Edit room ${room.roomNumber}` : 'Add a room'}</h3>
      {error && <ErrorState message={error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Room number" htmlFor={`rn-${id}`} error={errors.roomNumber?.message} labelClassName="text-base text-gray-900"><input id={`rn-${id}`} className={hotelFormInputCls} {...register('roomNumber')} /></FormField>
        <FormField label="Room type" htmlFor={`rt-${id}`} error={errors.roomType?.message} labelClassName="text-base text-gray-900"><input id={`rt-${id}`} className={hotelFormInputCls} placeholder="Deluxe double" {...register('roomType')} /></FormField>
        <FormField label="Capacity (guests)" htmlFor={`cap-${id}`} error={errors.capacity?.message} labelClassName="text-base text-gray-900"><input id={`cap-${id}`} type="number" min={1} className={hotelFormInputCls} {...register('capacity', { valueAsNumber: true })} /></FormField>
        <FormField label="Default price per night (EGP)" htmlFor={`pr-${id}`} error={errors.pricePerNight?.message} labelClassName="text-base text-gray-900"><input id={`pr-${id}`} type="number" min={0} step="0.01" className={hotelFormInputCls} {...register('pricePerNight', { valueAsNumber: true })} /></FormField>
      </div>
      <FormField label="Amenities (comma separated)" htmlFor={`am-${id}`} error={errors.amenities?.message} labelClassName="text-base text-gray-900"><input id={`am-${id}`} className={hotelFormInputCls} placeholder="WiFi, Balcony" {...register('amenities')} /></FormField>
      <div className="flex gap-3">
        <button type="submit" disabled={isSubmitting} className={primaryBtn}>{isSubmitting ? 'Saving...' : 'Save room'}</button>
        <button type="button" onClick={onDone} className={secondaryBtn}>Cancel</button>
      </div>
    </form>
  );
}

export function RoomsManager({ hotelId, rooms }: { hotelId: string; rooms: Room[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<'none' | 'new' | string>('none');
  const [toDelete, setToDelete] = useState<Room | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient(`/hotels/${hotelId}/rooms/${toDelete._id}`, { method: 'DELETE' });
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the room.');
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

  return (
    <section className="space-y-6 text-gray-900 dark:text-gray-100">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Rooms ({rooms.length})</h2>
        {mode !== 'new' && <button type="button" onClick={() => setMode('new')} className={primaryBtn}>Add room</button>}
      </div>
      {error && <ErrorState message={error} />}
      {mode === 'new' && <RoomForm hotelId={hotelId} onDone={() => setMode('none')} />}
      {rooms.length === 0 && mode !== 'new' ? (
        <HotelEmptyState title="No rooms yet" hint="Add your first room, then open dates for it under Availability." />
      ) : (
        <ul className="space-y-3">
          {rooms.map((room) => mode === room._id ? (
            <li key={room._id}><RoomForm hotelId={hotelId} room={room} onDone={() => setMode('none')} /></li>
          ) : (
            <li key={room._id} className="flex flex-wrap items-center justify-between gap-5 rounded-xl border bg-white p-6 text-gray-900">
              <div>
                <p className="font-medium">Room {room.roomNumber} · {room.roomType}</p>
                <p className="text-base text-gray-700">Sleeps {room.capacity} · {money(room.pricePerNight)} / night{room.amenities.length > 0 && ` · ${room.amenities.join(', ')}`}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setMode(room._id)} className={secondaryBtn}>Edit</button>
                <button type="button" onClick={() => setToDelete(room)} className={`${secondaryBtn} text-red-700`}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        destructive
        className="bg-white text-gray-900"
        highContrastActions
        loading={deleting}
        title="Delete this room?"
        message={`Room ${toDelete?.roomNumber ?? ''} will be removed permanently.`}
        confirmLabel="Delete room"
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </section>
  );
}
