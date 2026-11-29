// Calendar helpers. Dates travel through the app as ISO strings ("2026-11-29") and months as "2026-11".

const pad = (n) => String(n).padStart(2, '0');
const longMonth = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const shortDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short' });

export const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const todayIso = () => isoDate(new Date());
export const monthOf = (iso) => iso.slice(0, 7);
export const dayOf = (iso) => Number(iso.slice(8, 10));
export const parseIso = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10) || 1));

export function shiftMonth(month, by) {
  const date = parseIso(`${month}-01`);
  date.setMonth(date.getMonth() + by);
  return monthOf(isoDate(date));
}

export function addMonths(month, count) {
  return shiftMonth(month, count);
}

export const daysInMonth = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
export const dateInMonth = (month, day) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`;
export const monthLabel = (month) => longMonth.format(parseIso(`${month}-01`));
export const monthShort = (month) => shortMonth.format(parseIso(`${month}-01`));
export const dayLabel = (iso) => shortDay.format(parseIso(iso));
export const daysBetween = (fromIso, toIso) => Math.round((parseIso(toIso) - parseIso(fromIso)) / 86400000);

/** "today", "tomorrow", "in 6 days", "3 days ago": how far a date is from today, in words. */
export function dueInWords(iso, today = todayIso()) {
  const days = daysBetween(today, iso);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}
