/**
 * Mumbai's calendar day and hour, independent of the phone's own time zone.
 * No dependencies.
 */

const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
const HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });

/**
 * Today's date in Mumbai.
 *
 * @param now - The moment to convert (defaults to now).
 * @returns `YYYY-MM-DD`.
 * @remarks Taken in Asia/Kolkata so a late-evening look is not logged against tomorrow (or
 * yesterday) when the phone is set to another zone.
 */
export function mumbaiDay(now: Date = new Date()): string {
  return DAY.format(now);
}

/**
 * The hour of the day in Mumbai.
 *
 * @param now - The moment to convert (defaults to now).
 * @returns An integer from 0 to 23.
 */
export function mumbaiHour(now: Date = new Date()): number {
  return Number(HOUR.format(now)) % 24;
}
