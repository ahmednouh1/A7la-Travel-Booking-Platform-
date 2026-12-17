/** Offset of a time zone from UTC at a given instant, in ms (e.g. Africa/Cairo in winter = +2h). */
export function tzOffsetMs(timeZone: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(at / 1000) * 1000;
}

/**
 * The UTC instants where a calendar day starts and ends at an airport (GEN: airport time zones).
 * "2026-12-24" in Africa/Cairo is 2026-12-23T22:00Z .. 2026-12-24T22:00Z.
 */
export function localDayRange(date: string, timeZone?: string): { start: Date; end: Date } {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const midnight = (day: number) => {
    const guess = Date.UTC(y, m - 1, day);
    if (!timeZone) return new Date(guess);
    const first = guess - tzOffsetMs(timeZone, guess);
    return new Date(guess - tzOffsetMs(timeZone, first)); // second pass handles DST changes
  };
  return { start: midnight(d), end: midnight(d + 1) };
}
