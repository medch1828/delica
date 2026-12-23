const TIME_ZONE = 'Africa/Algiers';

export const formatNumber = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
export const formatDzd = (value: number) => `${formatNumber(Math.round(value))} DZD`;

const dateFormat = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, ...options });
  return (value: string | Date) => formatter.format(new Date(value));
};
/** Dec 28, 2026 */
export const formatDate = dateFormat({ month: 'short', day: 'numeric', year: 'numeric' });
/** Dec 28 */
export const formatDay = dateFormat({ month: 'short', day: 'numeric' });
/** Dec 28, 09:00 */
export const formatDateTime = dateFormat({ month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Dec 2026 */
export const formatMonth = dateFormat({ month: 'short', year: 'numeric' });

export function timeAgo(value: string | Date, now = Date.now()) {
  const minutes = Math.floor((now - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days} day${days === 1 ? '' : 's'} ago` : formatDate(value);
}

export function timeLeft(value: string | Date, now = Date.now()) {
  const minutes = Math.floor((new Date(value).getTime() - now) / 60_000);
  if (minutes <= 0) return 'Overdue';
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h left`;
  return `${Math.floor(hours / 24)} days left`;
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('');

/** Bakers see "Amira B.", never the full name. */
export const shortName = (name: string) => {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
};

export const orderCode = (n: number) => `ALG-${n}`;
export const customerCode = (n: number) => `CUS-${n}`;
export const businessCode = (n: number) => `BO-${n}`;
export const disputeCode = (n: number) => `DSP-${n}`;
export const reviewCode = (n: number) => `CM-${n}`;

/** "0550 12 34 56" and "+213 550 12 34 56" both become "+213550123456". Returns null when it is not an Algerian mobile. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/[\s().-]/g, '').replace(/^(\+|00)?213/, '').replace(/^0/, '');
  return /^[567]\d{8}$/.test(digits) ? `+213${digits}` : null;
}
export const formatPhone = (value: string) =>
  value.replace(/^\+213(\d{3})(\d{2})(\d{2})(\d{2})$/, '+213 $1 $2 $3 $4');

export const slugify = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bakery';
export const priceText = ({ price, unit }: { price: number; unit: string }) => (unit === 'from' ? `From ${formatDzd(price)}` : `${formatDzd(price)} / ${unit}`);
/** "1 photo", "3 photos", "2 bakeries". */
export const plural = (count: number, one: string, many = `${one}s`) => `${formatNumber(count)} ${count === 1 ? one : many}`;
/** Less than a day left, or already too late. */
export const isUrgent = (date: string | Date) => new Date(date).getTime() - Date.now() < 86_400_000;
