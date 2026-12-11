export type BookingType = 'flight' | 'hotel';
export type TestCard = 'success' | 'declined';
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export type PolicyResponse = {
  bookingType: BookingType;
  bookingId: string;
  policies: Record<string, unknown>;
  accepted: boolean;
  acceptedAt: string | null;
};

export type AcceptResponse = { accepted: boolean; acceptedAt: string };

export type PaymentResponse = {
  paymentId: string;
  bookingType: BookingType;
  bookingId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  clientSecret?: string;
  message?: string;
};

export const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

export function isBookingType(value: unknown): value is BookingType {
  return value === 'flight' || value === 'hotel';
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
}

export function bookingPath(type: BookingType, bookingId: string): string {
  return type === 'flight' ? `/bookings/flights/${bookingId}` : `/bookings/hotels/${bookingId}`;
}