// Money maths and formatting, plus the one HTML escaper every page shares.

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wholeDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const formatMoney = (amount) => dollars.format(amount);
export const formatWhole = (amount) => wholeDollars.format(Math.round(amount));
export const roundCents = (amount) => Math.round(amount * 100) / 100;
export const sum = (list, pick = (item) => item) => roundCents(list.reduce((total, item) => total + pick(item), 0));
export const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** A typed amount ("1,250.50", "$40") as a number of dollars, or 0 when it is not one. */
export function parseAmount(text) {
  const amount = Number(String(text).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount) ? roundCents(amount) : 0;
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => entities[char]);
