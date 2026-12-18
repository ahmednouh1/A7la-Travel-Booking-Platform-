// Shared hotel types + helpers (Hamza Gomaa). Shapes match backend/src/hotels.
export type Hotel = {
  _id: string;
  name: string;
  description: string;
  city: string;
  address: string;
  amenities: string[];
  status: 'ACTIVE' | 'INACTIVE';
};

export type Room = {
  _id: string;
  hotelId: string;
  roomNumber: string;
  roomType: string;
  capacity: number;
  pricePerNight: number;
  amenities: string[];
  status: 'ACTIVE' | 'INACTIVE';
};

export type AvailableRoom = Room & { nightlyPrices: number[]; totalPrice: number };
export type SearchHotel = Hotel & { availableRooms: AvailableRoom[]; cheapestRoomPrice: number };

export type HotelSearchResponse = {
  destination: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  totalHotels: number;
  hotels: SearchHotel[];
};

export type AvailableRoomsResponse = {
  hotelId: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  totalAvailableRooms: number;
  availableRooms: AvailableRoom[];
};

export type HotelPolicy = {
  checkInTime: string;
  checkOutTime: string;
  cancellationPolicy: string;
  refundPolicy: string;
  houseRules: string[];
};

export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'FAILED' | 'EXPIRED';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Pending payment',
  CONFIRMED: 'Confirmed',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
  EXPIRED: 'Expired',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'Payment pending',
  PAID: 'Payment completed / paid',
  FAILED: 'Payment failed',
  REFUNDED: 'Refunded',
};

export type HotelBooking = {
  _id: string;
  userId: string;
  hotelId: string;
  rooms: { roomId: string; roomNumber: string; nightlyPrices: number[]; totalPrice: number }[];
  checkIn: string;
  checkOut: string;
  guests: number;
  totalPrice: number;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentId?: string;
  holdExpiresAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  refundAmount?: number;
  refundPercent?: number;
  createdAt?: string;
};

/** Same tiers as backend/src/hotels/hotel-refund.ts: 7+ days 100%, 3+ days 50%, 1+ day 20%, else 0%. */
export function hotelRefundPreview(totalPrice: number, checkIn: string, now = Date.now()) {
  const days = (new Date(checkIn).getTime() - now) / 86_400_000;
  const percent = days >= 7 ? 100 : days >= 3 ? 50 : days >= 1 ? 20 : 0;
  return { percent, amount: Math.round(totalPrice * percent) / 100, started: days <= 0 };
}

export type NightStatus = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'BLOCKED';
export type RoomNight = { _id: string; roomId: string; date: string; status: NightStatus; pricePerNight?: number };

// ---------- helpers ----------
export const money = (value: number) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EGP' }).format(value);

/** Stay dates are calendar days, so always format them in UTC (no off-by-one in other time zones). */
export const shortDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));

export const todayISO = () => new Date().toISOString().slice(0, 10);

export function nightsBetween(checkIn: string, checkOut: string) {
  return Math.round((Date.parse(checkOut.slice(0, 10)) - Date.parse(checkIn.slice(0, 10))) / 86_400_000);
}

export function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads and validates ?checkIn=&checkOut=&guests= from the URL. `error` is set for bad input. */
export function parseStay(sp: Record<string, string | string[] | undefined>) {
  const checkIn = first(sp.checkIn) ?? '';
  const checkOut = first(sp.checkOut) ?? '';
  const guests = Number(first(sp.guests) ?? '1');
  if (!checkIn && !checkOut) return { checkIn, checkOut, guests: guests || 1, ready: false as const, error: null };
  let error: string | null = null;
  if (!DATE_RE.test(checkIn) || !DATE_RE.test(checkOut)) error = 'Choose both a check-in and a check-out date.';
  else if (checkIn < todayISO()) error = 'Check-in cannot be in the past.';
  else if (checkOut <= checkIn) error = 'Check-out must be after check-in.';
  else if (!Number.isInteger(guests) || guests < 1 || guests > 20) error = 'Guests must be a whole number between 1 and 20.';
  return { checkIn, checkOut, guests: guests || 1, ready: error === null, error };
}

export const STATUS_STYLES: Record<string, string> = {
  CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  PENDING_PAYMENT: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25',
  CANCELLED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  FAILED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  EXPIRED: 'bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-500/20',
};

export const PAYMENT_STATUS_STYLES: Record<PaymentStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25',
  PAID: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  FAILED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  REFUNDED: 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20',
};

export const inputCls = 'w-full min-w-0 rounded-lg border border-gray-400 bg-white px-4 py-3 text-base text-gray-900 placeholder:text-gray-500 focus:border-blue-600 focus:outline-none disabled:bg-gray-100 disabled:text-gray-600';
export const hotelFormInputCls = 'w-full min-w-0 rounded-lg border border-gray-400 bg-white px-4 py-3 text-base text-gray-900 placeholder:text-gray-500 focus:border-blue-600 focus:outline-none disabled:bg-gray-100 disabled:text-gray-600';
export const primaryBtn = 'inline-flex min-h-12 items-center justify-center rounded-lg bg-blue-700 px-5 py-3 text-base font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300 disabled:text-blue-950';
export const secondaryBtn = 'inline-flex min-h-12 items-center justify-center rounded-lg border border-gray-400 bg-white px-5 py-3 text-base font-medium text-gray-900 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:border-gray-300 disabled:bg-gray-100 disabled:text-gray-600';

export function paymentStatusMessage(booking: HotelBooking): string {
  if (booking.paymentStatus === 'PAID') {
    return 'Payment completed and verified by the backend.';
  }
  if (booking.paymentStatus === 'REFUNDED') {
    return 'The backend reports that this payment was refunded.';
  }
  if (booking.paymentStatus === 'FAILED') {
    if (booking.bookingStatus === 'EXPIRED') {
      return 'Payment was not completed before the room hold expired.';
    }
    if (booking.bookingStatus === 'CANCELLED') {
      return 'No payment is recorded as completed. The booking was cancelled and its room hold released.';
    }
    return 'The backend reports that payment failed. Payment has not been confirmed.';
  }
  if (booking.bookingStatus === 'EXPIRED') {
    return 'The room hold expired before payment was completed.';
  }
  if (booking.bookingStatus === 'CANCELLED') {
    return 'The booking was cancelled. Any held rooms have been released.';
  }
  if (booking.bookingStatus === 'PENDING_PAYMENT') {
    return 'Payment is still needed. Pay before the room hold expires, otherwise the rooms are released.';
  }
  return 'The booking status and payment status do not match. Contact support before relying on this reservation.';
}
