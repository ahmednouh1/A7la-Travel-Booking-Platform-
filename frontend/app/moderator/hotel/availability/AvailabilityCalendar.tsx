'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { apiClient } from '@/lib/api.client';
import { ApiError } from '@/lib/api-error';
import { inputCls, money, primaryBtn, secondaryBtn, todayISO, type NightStatus, type Room, type RoomNight } from '@/lib/hotels';
import { ErrorState } from '@/components/ErrorState';

const STYLE: Record<NightStatus | 'NONE', string> = {
  AVAILABLE: 'bg-green-100 text-green-900 border-green-300',
  BLOCKED: 'bg-red-100 text-red-900 border-red-300',
  BOOKED: 'bg-blue-100 text-blue-900 border-blue-300',
  HELD: 'bg-amber-100 text-amber-900 border-amber-300',
  NONE: 'bg-gray-100 text-gray-700 border-dashed border-gray-400',
};
const LABEL: Record<NightStatus | 'NONE', string> = { AVAILABLE: 'Open', BLOCKED: 'Blocked', BOOKED: 'Booked', HELD: 'Held', NONE: 'Not open' };

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

export function AvailabilityCalendar({ hotelId, rooms, nights }: { hotelId: string; rooms: Room[]; nights: RoomNight[] }) {
  const router = useRouter();
  const today = todayISO();
  const [roomId, setRoomId] = useState(rooms[0]._id);
  const [month, setMonth] = useState({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 });
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState<'AVAILABLE' | 'BLOCKED'>('AVAILABLE');
  const [price, setPrice] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const room = rooms.find((r) => r._id === roomId)!;
  const byDate = useMemo(() => {
    const map = new Map<string, RoomNight>();
    for (const n of nights) if (String(n.roomId) === roomId) map.set(n.date.slice(0, 10), n);
    return map;
  }, [nights, roomId]);

  const daysInMonth = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const offset = new Date(Date.UTC(month.y, month.m, 1)).getUTCDay();
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(month.y, month.m, 1)));
  const days = Array.from({ length: daysInMonth }, (_, i) => iso(month.y, month.m, i + 1));

  const selectable = (date: string) => date >= today && byDate.get(date)?.status !== 'BOOKED' && byDate.get(date)?.status !== 'HELD';
  const toggle = (date: string) => setSelected((cur) => (cur.includes(date) ? cur.filter((d) => d !== date) : [...cur, date]));
  const shift = (delta: number) => setMonth(({ y, m }) => { const d = new Date(Date.UTC(y, m + delta, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });

  function clearFeedback() {
    setError(null);
    setMessage(null);
  }

  function showError(text: string) {
    setMessage(null);
    setError(text);
  }

  function addRange() {
    clearFeedback();
    if (!range.from || !range.to || range.to < range.from) return showError('Pick a valid date range (first night to last night).');
    const add: string[] = [];
    for (let t = Date.parse(range.from); t <= Date.parse(range.to) && add.length < 366; t += 86_400_000) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (selectable(d)) add.push(d);
    }
    setSelected((cur) => [...new Set([...cur, ...add])]);
  }

  async function apply() {
    clearFeedback();
    if (selected.length === 0) return showError('Select at least one date.');
    if (price !== '' && (!Number.isFinite(Number(price)) || Number(price) < 0)) return showError('Price must be zero or more.');
    setBusy(true);
    try {
      await apiClient(`/hotels/${hotelId}/rooms/${roomId}/availability`, {
        method: 'POST',
        body: { dates: selected, status, ...(price !== '' ? { pricePerNight: Number(price) } : {}) },
      });
      setMessage(`${selected.length} night${selected.length === 1 ? '' : 's'} updated.`);
      setSelected([]);
      router.refresh();
    } catch (e) {
      showError(e instanceof ApiError ? e.message : 'Could not update availability.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-7 text-gray-900 dark:text-gray-100">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="room" className="mb-2 block text-base font-medium text-gray-900 dark:text-gray-100">Room</label>
          <select id="room" value={roomId} disabled={busy} onChange={(e) => { clearFeedback(); setRoomId(e.target.value); setSelected([]); }} className={`${inputCls} w-64`}>
            {rooms.map((r) => <option key={r._id} value={r._id}>Room {r.roomNumber} · {r.roomType}</option>)}
          </select>
        </div>
        <p className="text-base text-gray-700 dark:text-gray-200">Default price {money(room.pricePerNight)} / night. A date can only be booked once it is <strong>open</strong>.</p>
      </div>

      <div className="rounded-xl border bg-white p-6 text-gray-900">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" onClick={() => shift(-1)} disabled={busy} className={secondaryBtn} aria-label="Previous month">←</button>
          <h2 className="text-xl font-semibold">{monthLabel}</h2>
          <button type="button" onClick={() => shift(1)} disabled={busy} className={secondaryBtn} aria-label="Next month">→</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm font-medium text-gray-700">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: offset }, (_, i) => <div key={`e${i}`} />)}
          {days.map((date) => {
            const night = byDate.get(date);
            const key = night?.status ?? 'NONE';
            const can = selectable(date);
            const isSel = selected.includes(date);
            return (
              <button key={date} type="button" disabled={!can || busy} onClick={() => { clearFeedback(); toggle(date); }} aria-pressed={isSel}
                title={`${date}: ${LABEL[key]}${night?.pricePerNight !== undefined ? ` · ${money(night.pricePerNight)}` : ''}`}
                className={`min-h-16 rounded-md border p-2 text-sm ${STYLE[key]} ${isSel ? 'ring-2 ring-blue-700' : ''} ${can ? 'hover:brightness-95' : 'cursor-not-allowed'}`}>
                <span className="block font-medium">{Number(date.slice(8))}</span>
                <span className="block truncate">{night?.pricePerNight !== undefined ? money(night.pricePerNight) : LABEL[key]}</span>
              </button>
            );
          })}
        </div>
        <ul className="mt-4 flex flex-wrap gap-4 text-sm text-gray-800">
          {(Object.keys(STYLE) as (keyof typeof STYLE)[]).map((k) => <li key={k} className="flex items-center gap-1"><span className={`inline-block h-3 w-3 rounded border ${STYLE[k]}`} />{LABEL[k]}</li>)}
        </ul>
      </div>

      <div className="space-y-6 rounded-xl border bg-white p-6 text-gray-900">
        <h3 className="text-xl font-semibold">Update selected dates <span className="text-base font-normal text-gray-700">({selected.length} selected)</span></h3>
        {error && <ErrorState message={error} />}
        {message && <p role="status" className="rounded-md bg-green-50 p-3 text-sm text-green-800">{message}</p>}
        <div className="flex flex-wrap items-end gap-3">
          <div><label htmlFor="from" className="mb-2 block text-base font-medium text-gray-900">Range from</label><input id="from" type="date" min={today} value={range.from} disabled={busy} onChange={(e) => { clearFeedback(); setRange({ ...range, from: e.target.value }); }} className={inputCls} /></div>
          <div><label htmlFor="to" className="mb-2 block text-base font-medium text-gray-900">to (last night)</label><input id="to" type="date" min={range.from || today} value={range.to} disabled={busy} onChange={(e) => { clearFeedback(); setRange({ ...range, to: e.target.value }); }} className={inputCls} /></div>
          <button type="button" onClick={addRange} disabled={busy} className={secondaryBtn}>Add range</button>
          <button type="button" onClick={() => { clearFeedback(); setSelected([]); }} disabled={busy || selected.length === 0} className={secondaryBtn}>Clear</button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div><label htmlFor="status" className="mb-2 block text-base font-medium text-gray-900">Set as</label>
            <select id="status" value={status} disabled={busy} onChange={(e) => { clearFeedback(); setStatus(e.target.value as 'AVAILABLE' | 'BLOCKED'); }} className={inputCls}>
              <option value="AVAILABLE">Open for booking</option><option value="BLOCKED">Blocked</option>
            </select></div>
          <div><label htmlFor="price" className="mb-2 block text-base font-medium text-gray-900">Price per night ($, optional)</label>
            <input id="price" type="number" min={0} step="0.01" value={price} disabled={busy} onChange={(e) => { clearFeedback(); setPrice(e.target.value); }} placeholder={String(room.pricePerNight)} className={inputCls} /></div>
          <button type="button" onClick={apply} disabled={busy || selected.length === 0} className={primaryBtn}>{busy ? 'Saving...' : 'Apply'}</button>
        </div>
      </div>
    </section>
  );
}
