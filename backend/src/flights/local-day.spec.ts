import { localDayRange } from './local-day';

describe('localDayRange', () => {
  it('uses the airport local day (Cairo is UTC+2 in December)', () => {
    const { start, end } = localDayRange('2026-12-24', 'Africa/Cairo');
    expect(start.toISOString()).toBe('2026-12-23T22:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-24T22:00:00.000Z');
  });

  it('works east of Cairo and without a time zone', () => {
    expect(localDayRange('2026-12-24', 'Asia/Dubai').start.toISOString()).toBe('2026-12-23T20:00:00.000Z');
    expect(localDayRange('2026-12-24').start.toISOString()).toBe('2026-12-24T00:00:00.000Z');
  });
});
