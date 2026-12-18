/**
 * FLT-28 (optional): seat layout generated from the cabin inventory.
 * Cabins are placed front to back (First, Business, Premium economy, Economy) and rows are
 * numbered across the whole aircraft, so a seat label like "12C" is unique on the flight.
 */
export const CABIN_ORDER = [
  'FIRST',
  'BUSINESS',
  'PREMIUM_ECONOMY',
  'ECONOMY',
] as const;

const LETTERS: Record<string, string[]> = {
  FIRST: ['A', 'C', 'D', 'F'],
  BUSINESS: ['A', 'C', 'D', 'F'],
  PREMIUM_ECONOMY: ['A', 'B', 'C', 'D', 'E', 'F'],
  ECONOMY: ['A', 'B', 'C', 'D', 'E', 'F'],
};

export type CabinLike = { cabinId: string; cabin: string; totalSeats: number };
export type SeatRow = { row: number; seats: string[] };

export function lettersFor(cabin: string) {
  return LETTERS[cabin] ?? LETTERS.ECONOMY;
}

/** All rows of every cabin, in order. */
export function buildSeatLayout(cabins: CabinLike[]): Map<string, SeatRow[]> {
  const sorted = [...cabins].sort(
    (a, b) =>
      CABIN_ORDER.indexOf(a.cabin as never) -
      CABIN_ORDER.indexOf(b.cabin as never),
  );
  const layout = new Map<string, SeatRow[]>();
  let nextRow = 1;
  for (const cabin of sorted) {
    const letters = lettersFor(cabin.cabin);
    const rows: SeatRow[] = [];
    let left = Math.max(0, Math.floor(cabin.totalSeats));
    while (left > 0) {
      const count = Math.min(letters.length, left);
      rows.push({
        row: nextRow,
        seats: letters.slice(0, count).map((l) => `${nextRow}${l}`),
      });
      left -= count;
      nextRow += 1;
    }
    layout.set(cabin.cabinId, rows);
  }
  return layout;
}

/** The seat labels of one cabin. */
export function seatsOfCabin(
  cabins: CabinLike[],
  cabinId: string,
): Set<string> {
  const rows = buildSeatLayout(cabins).get(cabinId) ?? [];
  return new Set(rows.flatMap((r) => r.seats));
}
