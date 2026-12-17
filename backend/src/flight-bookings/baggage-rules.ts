import { BadRequestException } from '@nestjs/common';

export interface BaggagePolicyShape {
  checkedBaggageKg?: number;
  cabinBaggageKg?: number;
  extraBaggagePrice?: number;
  /** optional: checked bags included in the fare (default: 1 when the airline allows checked baggage, else 0) */
  freeCheckedBags?: number;
  /** optional: extra (paid) checked bags allowed per passenger (default 2) */
  maxExtraBags?: number;
  maxExtraBagsPerPassenger?: number;
}

export const DEFAULT_MAX_EXTRA_BAGS = 2;

const num = (v: unknown, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

/**
 * Applies the airline baggage policy to the chosen bags (FLT-08/FLT-21).
 * Free bags cost nothing, every bag above them costs `extraBaggagePrice`, and a passenger may not
 * exceed `maxExtraBags` paid bags. Returns the total fee to add to the fare.
 */
export function priceBaggage(
  passengers: { baggage?: { checkedBags?: number } }[],
  rawPolicy: Record<string, unknown> | undefined,
): number {
  const policy = (rawPolicy ?? {}) as BaggagePolicyShape;
  const free = num(policy.freeCheckedBags, num(policy.checkedBaggageKg, 0) > 0 ? 1 : 0);
  const maxExtra = num(policy.maxExtraBags ?? policy.maxExtraBagsPerPassenger, DEFAULT_MAX_EXTRA_BAGS);
  const price = num(policy.extraBaggagePrice, 0);

  let fee = 0;
  passengers.forEach((p, i) => {
    const checked = p.baggage?.checkedBags ?? 0;
    const extra = Math.max(0, checked - free);
    if (extra > maxExtra) {
      throw new BadRequestException(
        `Passenger ${i + 1}: this airline allows ${free} free checked bag(s) and at most ${maxExtra} extra bag(s) per passenger`,
      );
    }
    fee += extra * price;
  });
  return Math.round(fee * 100) / 100;
}
