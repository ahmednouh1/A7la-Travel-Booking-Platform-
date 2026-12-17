/**
 * Refund for cancelling a CONFIRMED hotel booking, by full days before check-in:
 *   7 or more days -> 100%, 3 to 6 days -> 50%, 1 to 2 days -> 20%, less than 1 day -> 0%.
 */
export const HOTEL_REFUND_TIERS = [
  { minDays: 7, percent: 100 },
  { minDays: 3, percent: 50 },
  { minDays: 1, percent: 20 },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export function hotelRefund(totalPrice: number, checkIn: Date, now = new Date()) {
  const daysBefore = (checkIn.getTime() - now.getTime()) / DAY_MS;
  const percent = HOTEL_REFUND_TIERS.find((t) => daysBefore >= t.minDays)?.percent ?? 0;
  const amount = Math.round(totalPrice * percent) / 100;
  return { percent, amount, daysBefore };
}
