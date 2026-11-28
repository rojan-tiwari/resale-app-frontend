import { NepalDatePipe } from '../../shared/pipes/nepal-date-pipe';

const pipe = new NepalDatePipe();

/** The calendar day of an instant in Nepal (`2026-11-21`), for comparing "today" with the day something happened. */
const dayOf = (value: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(value);

/**
 * When something happened, as a row of the inbox shows it: the time for today (`2:00 pm`), the date for any other day (`20 Oct 2026`).
 * Days are Nepal days (UTC+05:45), not the browser's. An unreadable value gives an empty string.
 */
export function whenLabel(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) {
    return '';
  }
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return '';
  }
  return pipe.transform(at, dayOf(at) === dayOf(now) ? 'time' : 'date');
}
