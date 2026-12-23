/** Algeria is UTC+1 all year, so months are cut one hour before UTC midnight. */
const OFFSET = 3_600_000;
export const DAY = 24 * 3_600_000;

export function monthStart(monthsAgo = 0, now = new Date()) {
  const local = new Date(now.getTime() + OFFSET);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - monthsAgo, 1) - OFFSET);
}
export const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
export const percentChange = (now: number, before: number) => (before ? Math.round(((now - before) / before) * 100) : null);
