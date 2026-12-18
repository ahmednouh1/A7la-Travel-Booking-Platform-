'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient } from '@/lib/api.client';
import { ErrorState } from '@/components/ErrorState';

type Cabin = { cabinId: string; cabin: string; price: number; availableSeats: number };
type Flight = {
  _id: string; flightNumber: string; departureAirportCode: string; arrivalAirportCode: string;
  departureAt: string; arrivalAt: string; status: string;
};
type Passenger = { firstName: string; lastName: string; passengerType: 'ADULT' | 'CHILD' | 'INFANT'; dateOfBirth: string; passportNumber: string; checkedBags: number; cabinBags: number; extraBaggageKg: number };
type HoldResponse = { hold: { _id: string }; expiresAt: string; holdDurationMinutes: number };
type BookingResponse = { booking: { _id: string } };
const blankPassenger = (): Passenger => ({ firstName: '', lastName: '', passengerType: 'ADULT', dateOfBirth: '', passportNumber: '', checkedBags: 0, cabinBags: 1, extraBaggageKg: 0 });
const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' }).format(value);
const dateTime = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export function BookingWizard({ flight, cabins }: { flight: Flight; cabins: Cabin[] }) {
  const router = useRouter();
  const [cabinId, setCabinId] = useState(cabins[0]?.cabinId ?? '');
  const [passengerCount, setPassengerCount] = useState(1);
  const [hold, setHold] = useState<HoldResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [passengers, setPassengers] = useState<Passenger[]>([blankPassenger()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cabin = cabins.find((item) => item.cabinId === cabinId);
  const total = useMemo(() => (cabin?.price ?? 0) * passengerCount, [cabin, passengerCount]);

  useEffect(() => {
    if (!hold) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((new Date(hold.expiresAt).getTime() - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [hold]);

  function changePassengerCount(count: number) {
    setPassengerCount(count);
    setPassengers((current) => Array.from({ length: count }, (_, index) => current[index] ?? blankPassenger()));
  }
  function updatePassenger(index: number, field: keyof Passenger, value: string | number) {
    setPassengers((current) => current.map((passenger, item) => item === index ? { ...passenger, [field]: value } : passenger));
  }

  async function holdSeats(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await apiClient<HoldResponse>('/flight-bookings/hold', { method: 'POST', body: { flightId: flight._id, cabinId, passengerCount } });
      setHold(response);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Seats could not be held. Please try again.'); }
    finally { setBusy(false); }
  }

  async function submitPassengers(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      if (!hold || secondsLeft <= 0) throw new Error('Your seat hold expired. Please hold seats again.');
      const response = await apiClient<BookingResponse>('/flight-bookings', {
        method: 'POST',
        body: { holdId: hold.hold._id, passengers: passengers.map(({ firstName, lastName, passengerType, dateOfBirth, passportNumber, checkedBags, cabinBags, extraBaggageKg }) => ({ firstName: firstName.trim(), lastName: lastName.trim(), passengerType, dateOfBirth, passportNumber: passportNumber.trim(), baggage: { checkedBags, cabinBags, extraBaggageKg } })) },
      });
      router.push('/checkout?type=flight&bookingId=' + encodeURIComponent(response.booking._id));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Passenger details could not be saved. Please try again.'); }
    finally { setBusy(false); }
  }

  const inputClass = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm';
  return (
    <div className="mx-auto max-w-4xl space-y-6 py-6">
      <Link href={'/flights/' + flight._id} className="text-sm text-blue-700 hover:underline">← Flight details</Link>
      <header><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600">FLIGHT {flight.flightNumber}</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Book your flight</h1><p className="mt-2 text-sm text-gray-600">{flight.departureAirportCode} → {flight.arrivalAirportCode} · {dateTime(flight.departureAt)}</p></header>
      <section className="grid gap-4 rounded-xl border bg-white p-5 sm:grid-cols-3">
        <label className="text-sm font-medium">Cabin<select className={inputClass} value={cabinId} disabled={!!hold} onChange={(event) => setCabinId(event.target.value)}>{cabins.map((item) => <option key={item.cabinId} value={item.cabinId}>{item.cabin.replaceAll('_', ' ')} · {money(item.price)} per passenger</option>)}</select></label>
        <label className="text-sm font-medium">Passengers<select className={inputClass} value={passengerCount} disabled={!!hold} onChange={(event) => changePassengerCount(Number(event.target.value))}>{Array.from({ length: Math.min(cabin?.availableSeats ?? 1, 9) }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
        <div className="text-sm"><span className="font-medium">Trip total</span><p className="mt-2 text-xl font-semibold">{money(total)}</p><p className="text-xs text-gray-500">Final charges and policy are shown at checkout.</p></div>
      </section>
      {error && <ErrorState message={error} />}
      {!hold ? <form onSubmit={holdSeats}><button disabled={busy || !cabinId} className="rounded-lg bg-blue-700 shadow-sm px-5 py-3 font-medium text-white disabled:opacity-50">{busy ? 'Holding seats…' : 'Hold seats and continue'}</button><p className="mt-2 text-xs text-gray-500">Seats are reserved temporarily while you enter passenger details.</p></form> : (
        <section className="space-y-5 rounded-xl border bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Passenger details</h2><p className="text-sm text-gray-600">Enter each passenger exactly as shown on their travel document.</p></div><p role="timer" aria-live="polite" className={secondsLeft < 120 ? 'rounded bg-red-50 px-3 py-2 text-sm font-semibold text-red-700' : 'rounded bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800'}>{secondsLeft > 0 ? 'Hold expires in ' + Math.floor(secondsLeft / 60) + ':' + String(secondsLeft % 60).padStart(2, '0') : 'Hold expired'}</p></div>
          {secondsLeft <= 0 ? <div><p className="mb-3 text-sm text-red-700">Your seats were released. Start again to get a new hold.</p><button className="rounded-md border px-4 py-2 text-sm" onClick={() => setHold(null)}>Choose seats again</button></div> : <form className="space-y-6" onSubmit={submitPassengers}>
            {passengers.map((passenger, index) => <fieldset key={index} className="grid gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-2"><legend className="px-2 font-medium">Passenger {index + 1}</legend>
              <label className="text-sm">First name<input className={inputClass} required minLength={1} maxLength={50} autoComplete="given-name" value={passenger.firstName} onChange={(event) => updatePassenger(index, 'firstName', event.target.value)} /></label>
              <label className="text-sm">Last name<input className={inputClass} required minLength={1} maxLength={50} autoComplete="family-name" value={passenger.lastName} onChange={(event) => updatePassenger(index, 'lastName', event.target.value)} /></label>
              <label className="text-sm">Passenger type<select className={inputClass} value={passenger.passengerType} onChange={(event) => updatePassenger(index, 'passengerType', event.target.value)}><option value="ADULT">Adult (12+)</option><option value="CHILD">Child (2-11)</option><option value="INFANT">Infant (under 2)</option></select></label>
              <label className="text-sm">Date of birth<input className={inputClass} required type="date" max={new Date().toISOString().slice(0, 10)} value={passenger.dateOfBirth} onChange={(event) => updatePassenger(index, 'dateOfBirth', event.target.value)} /></label>
              <label className="text-sm">Passport number<input className={inputClass} required minLength={6} maxLength={9} pattern="[A-Za-z0-9]{6,9}" title="6 to 9 letters or digits" autoComplete="off" value={passenger.passportNumber} onChange={(event) => updatePassenger(index, 'passportNumber', event.target.value)} /></label>
              <div className="grid grid-cols-3 gap-2"><label className="text-xs">Checked bags<input className={inputClass} type="number" min={0} max={10} value={passenger.checkedBags} onChange={(event) => updatePassenger(index, 'checkedBags', Number(event.target.value))} /></label><label className="text-xs">Cabin bags<input className={inputClass} type="number" min={0} max={5} value={passenger.cabinBags} onChange={(event) => updatePassenger(index, 'cabinBags', Number(event.target.value))} /></label><label className="text-xs">Extra kg<input className={inputClass} type="number" min={0} max={100} value={passenger.extraBaggageKg} onChange={(event) => updatePassenger(index, 'extraBaggageKg', Number(event.target.value))} /></label></div>
            </fieldset>)}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm">Total for {passengerCount}: <strong>{money(total)}</strong></p><button disabled={busy || secondsLeft <= 0} className="rounded-lg bg-blue-700 shadow-sm px-5 py-3 font-medium text-white disabled:opacity-50">{busy ? 'Saving details…' : 'Continue to checkout'}</button></div>
          </form>}
        </section>
      )}
    </div>
  );
}
