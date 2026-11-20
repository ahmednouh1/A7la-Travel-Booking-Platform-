export interface CancellationTier {
  daysBefore: number;
  refundPercent: number;
}

export function daysUntil(target: Date, now: Date = new Date()): number {
  const diff = target.getTime() - now.getTime();
  return Math.floor(diff / (24 * 60 * 60 * 1000));
}

export function calculateRefundPercent(
  tiers: CancellationTier[] | undefined,
  daysRemaining: number,
): number {
  if (!tiers || tiers.length === 0) {
    return 0;
  }
  const applicable = tiers
    .filter((tier) => tier.daysBefore <= daysRemaining)
    .sort((a, b) => b.daysBefore - a.daysBefore);
  return applicable.length > 0 ? applicable[0].refundPercent : 0;
}

export function calculateRefundAmount(
  totalPrice: number,
  refundPercent: number,
): number {
  return Math.round(totalPrice * refundPercent) / 100;
}