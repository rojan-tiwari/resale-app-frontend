import { whenLabel } from './when-label';

describe('whenLabel', () => {
  // 03:00 UTC is 08:45 in Nepal (UTC+05:45), on 21 November.
  const now = new Date('2026-11-21T03:00:00Z');

  it('shows the time for something that happened today', () => {
    expect(whenLabel('2026-11-21T08:15:00Z', new Date('2026-11-21T10:00:00Z'))).toBe('2:00 pm');
  });

  it('shows the date for another day', () => {
    expect(whenLabel('2026-10-20T08:15:00Z', now)).toBe('20 Oct 2026');
  });

  it('counts days in Nepal, not in UTC', () => {
    // 18:30 UTC on the 20th is 00:15 on the 21st in Nepal: the same day as `now`, although the UTC date differs.
    expect(whenLabel('2026-11-20T18:30:00Z', now)).toBe('12:15 am');
    // 18:00 UTC on the 20th is 23:45 on the 20th in Nepal: yesterday.
    expect(whenLabel('2026-11-20T18:00:00Z', now)).toBe('20 Nov 2026');
  });

  it('gives nothing for a missing or unreadable value', () => {
    expect(whenLabel(null, now)).toBe('');
    expect(whenLabel(undefined, now)).toBe('');
    expect(whenLabel('', now)).toBe('');
    expect(whenLabel('not a date', now)).toBe('');
  });
});
