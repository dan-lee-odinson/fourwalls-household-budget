// Turns a bank or card statement into transactions. A file is first read into rows of cells (CSV, Excel) or lines of
// text (PDF, a photo through OCR); then the date, description and amount of each row are found, money in is told
// from money out, and each payee gets a best-guess category.

import { isoDate, todayIso } from './dates.js';
import { roundCents } from './money.js';

const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const datePattern = String.raw`\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}\s+[A-Za-z]{3,9}\.?(?:,?\s+\d{2,4})?|[A-Za-z]{3,9}\.?\s+\d{1,2}(?:,?\s+\d{4})?`;
const amountPattern = String.raw`[-+]?\(?\s?[$£€]?\s?[-+]?\d[\d,]*\.\d{2}\)?-?(?:\s?(?:CR|DR)\b)?`;

/** Which reader a file needs, by its name and type: "csv", "xlsx", "pdf", "image", or null. */
export function statementKind(file) {
  const name = file.name.toLowerCase();
  if (/\.(csv|tsv|txt)$/.test(name) || file.type === 'text/csv') return 'csv';
  if (/\.xlsx$/.test(name)) return 'xlsx';
  if (/\.pdf$/.test(name) || file.type === 'application/pdf') return 'pdf';
  if (/\.(png|jpe?g|webp|bmp)$/.test(name) || file.type.startsWith('image/')) return 'image';
  return null;
}

/** Read a statement file into rows of cells. `onProgress` hears how far OCR has got, from 0 to 1. */
export async function readStatementRows(file, onProgress = () => {}) {
  const kind = statementKind(file);
  if (kind === 'csv') return (await import('./readers/csv.js')).readCsvRows(await file.text());
  if (kind === 'xlsx') return (await import('./readers/xlsx.js')).readXlsxRows(await file.arrayBuffer());
  if (kind === 'pdf') {
    const pdf = await import('./readers/pdf.js');
    const buffer = await file.arrayBuffer();
    const lines = await pdf.readPdfLines(buffer);
    if (lines.length > 0) return rowsFromLines(lines);
    const scans = await pdf.pageImages(buffer);
    if (scans.length === 0) throw new Error('No text or page pictures were found in this PDF. Try a CSV export from your bank.');
    return rowsFromLines(await (await import('./readers/ocr.js')).readImageLines(scans, onProgress));
  }
  if (kind === 'image') return rowsFromLines(await (await import('./readers/ocr.js')).readImageLines([file], onProgress));
  throw new Error('That file type is not read here. Choose a CSV, an Excel .xlsx, a PDF or a photo (PNG or JPEG).');
}

/** A date written almost any way a statement writes one, as an ISO date, or null. */
export function parseStatementDate(text, dayFirst = false, today = todayIso()) {
  const value = String(text).trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
  let year;
  let month;
  let day;
  let match;
  if ((match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value))) [, year, month, day] = match.map(Number);
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(value))) {
    const [first, second] = [Number(match[1]), Number(match[2])];
    [day, month] = dayFirst || first > 12 ? [first, second] : [second, first];
    year = match[3] ? Number(match[3]) : undefined;
  } else if ((match = /^(\d{1,2}) ([A-Za-z]{3})[A-Za-z]*\.?(?: (\d{2,4}))?$/.exec(value))) {
    day = Number(match[1]);
    month = monthNames.indexOf(match[2].toLowerCase()) + 1;
    year = match[3] ? Number(match[3]) : undefined;
  } else if ((match = /^([A-Za-z]{3})[A-Za-z]*\.? (\d{1,2})(?: (\d{4}))?$/.exec(value))) {
    month = monthNames.indexOf(match[1].toLowerCase()) + 1;
    day = Number(match[2]);
    year = match[3] ? Number(match[3]) : undefined;
  } else return null;
  if (year === undefined) {
    year = Number(today.slice(0, 4));
    if (`${year}-${String(month).padStart(2, '0')}` > today.slice(0, 7)) year--;
  } else if (year < 100) year += 2000;
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31 && year > 1990 && year < 2100)) return null;
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 ? isoDate(date) : null;
}

/** An amount as a statement writes it: "$1,204.50", "(42.10)", "42.10-", "18.00 CR". Returns { value, credit } or null. */
export function parseStatementAmount(text) {
  const raw = String(text).trim();
  if (!/\d/.test(raw) || /[A-Za-z]/.test(raw.replace(/\b(CR|DR|USD|GBP|EUR)\b/gi, ''))) return null;
  const digits = raw.replace(/[^0-9.]/g, '');
  if (digits === '' || digits.split('.').length > 2) return null;
  const negative = /^\s*[-(]|-\s*$|\(.*\)|[$£€]\s?-/.test(raw.replace(/\s?(CR|DR)\b/gi, ''));
  return { value: roundCents(Number(digits) * (negative ? -1 : 1)), credit: /\bCR\b/i.test(raw) };
}

/** Lines of statement text as rows of [date, description, amount]: a date opens the line, the amount follows the words. */
export function rowsFromLines(lines) {
  const linePattern = new RegExp(`^\\s*(${datePattern})\\s+(?:(?:${datePattern})\\s+)?(.*?)\\s+(${amountPattern})(?:\\s+${amountPattern})?\\s*$`);
  const rows = [['Date', 'Description', 'Amount']];
  for (const line of lines) {
    const match = linePattern.exec(line.replace(/[|]/g, ' ').replace(/(\d)\s([.,]\d{2})\b/g, '$1$2'));
    if (match && /[A-Za-z]/.test(match[2])) rows.push([match[1], match[2].trim(), match[3]]);
  }
  return rows;
}

const headerWords = {
  date: /date|posted/i,
  payee: /description|payee|detail|memo|narrative|merchant|name|reference|transaction$/i,
  amount: /^amount|amount$|value/i,
  out: /debit|withdraw|paid out|money out|charge|spent/i,
  in: /credit|deposit|paid in|money in|received/i,
};

/** Which column holds what: from the header row when there is one, else from what the cells look like. */
export function findColumns(rows) {
  const width = Math.max(...rows.map((row) => row.length));
  for (let at = 0; at < Math.min(rows.length, 12); at++) {
    const columns = {};
    rows[at].forEach((cell, index) => {
      for (const [key, pattern] of Object.entries(headerWords)) if (columns[key] === undefined && pattern.test(cell) && parseStatementAmount(cell) === null) columns[key] = index;
    });
    if (columns.date !== undefined && (columns.amount !== undefined || columns.out !== undefined)) return { ...columns, firstRow: at + 1 };
  }
  const score = (index, test) => rows.filter((row) => test(row[index] ?? '')).length;
  const order = [...Array(width).keys()];
  const date = order.reduce((best, index) => (score(index, (cell) => parseStatementDate(cell) !== null) > score(best, (cell) => parseStatementDate(cell) !== null) ? index : best), 0);
  const amount = order.filter((index) => index !== date).reduce((best, index) => (score(index, (cell) => /\d[.,]\d{2}\b/.test(cell) && parseStatementAmount(cell) !== null) >= score(best, (cell) => /\d[.,]\d{2}\b/.test(cell) && parseStatementAmount(cell) !== null) ? index : best), date === 0 ? 1 : 0);
  const payee = order.filter((index) => index !== date && index !== amount).reduce((best, index) => (score(index, (cell) => /[A-Za-z]{3}/.test(cell)) > score(best, (cell) => /[A-Za-z]{3}/.test(cell)) ? index : best), order.find((index) => index !== date && index !== amount) ?? 0);
  return { date, amount, payee, firstRow: 0 };
}

/**
 * The transactions in a statement's rows. `outIs` says how money out is written in a single amount column:
 * "negative" (most bank exports), "positive" (most card statements) or "auto" to go by the majority.
 * Returns { entries: [{ date, payee, amount, direction }], unread, outIs }.
 */
export function findTransactions(rows, outIs = 'auto') {
  const columns = findColumns(rows);
  const body = rows.slice(columns.firstRow);
  const dayFirst = body.some((row) => Number(/^(\d{1,2})[/.-]\d{1,2}/.exec(row[columns.date] ?? '')?.[1]) > 12);
  const read = [];
  let unread = 0;
  for (const row of body) {
    const date = parseStatementDate(row[columns.date] ?? '', dayFirst);
    const payee = (row[columns.payee ?? -1] ?? '').replace(/\s+/g, ' ').trim();
    const single = columns.amount !== undefined ? parseStatementAmount(row[columns.amount] ?? '') : null;
    const paidOut = columns.out !== undefined ? parseStatementAmount(row[columns.out] ?? '') : null;
    const paidIn = columns.in !== undefined ? parseStatementAmount(row[columns.in] ?? '') : null;
    if (!date || (!single && !paidOut && !paidIn)) {
      unread++;
      continue;
    }
    if (paidOut && paidOut.value !== 0) read.push({ date, payee, amount: Math.abs(paidOut.value), direction: 'out' });
    else if (paidIn && paidIn.value !== 0) read.push({ date, payee, amount: Math.abs(paidIn.value), direction: 'in' });
    else if (single && single.value !== 0) read.push({ date, payee, signed: single.value, credit: single.credit });
  }
  const signed = read.filter((entry) => entry.signed !== undefined);
  const convention = outIs !== 'auto' ? outIs : signed.filter((entry) => entry.signed < 0).length >= signed.length / 2 && signed.some((entry) => entry.signed < 0) ? 'negative' : 'positive';
  const moneyIn = /payroll|salary|direct dep|deposit|refund|payment received|payment - thank|thank you|interest paid|cashback|transfer from/i;
  const entries = read.map((entry) => {
    if (entry.signed === undefined) return entry;
    const out = entry.credit ? false : convention === 'negative' ? entry.signed < 0 : entry.signed > 0 && !moneyIn.test(entry.payee);
    return { date: entry.date, payee: entry.payee, amount: Math.abs(entry.signed), direction: out ? 'out' : 'in' };
  });
  return { entries, unread, outIs: convention };
}

const categoryHints = [
  [/rent\b|landlord|mortgage|letting/i, 'rent'],
  [/market|grocer|supermarket|bakery|butcher|farm|food ?store|aldi|lidl|co-?op|whole ?foods|trader joe|kroger|safeway|tesco|sainsbury|costco/i, 'groceries'],
  [/electric|energy|power|water|gas (?:co|bill|company)|utilit|internet|broadband|fibre|fiber|sewer/i, 'utilities'],
  [/fuel|petrol|gas station|shell|chevron|exxon|\bbp\b|parking|transit|bus|rail|train|metro|uber|lyft|taxi|toll|garage|auto|tyre|tire|bike/i, 'transport'],
  [/childcare|nursery|daycare|school|after-?school|tuition|babysit/i, 'childcare'],
  [/insurance|insur\b|assurance/i, 'insurance'],
  [/mobile|phone|wireless|telecom|verizon|t-mobile|vodafone|at&t/i, 'phone'],
  [/pharmac|chemist|dentist|dental|doctor|clinic|optic|hospital|medical|health/i, 'health'],
  [/restaurant|cafe|coffee|pizza|noodle|burger|grill|diner|takeaway|bistro|\bbar\b|pub\b|sushi|taco|kitchen|eatery|doordash|deliveroo|grubhub/i, 'eatingout'],
  [/netflix|spotify|disney|streaming|subscription|icloud|cloud storage|prime video|youtube|hulu|membership/i, 'subscriptions'],
  [/cinema|theatre|theater|museum|book|game|toy|hobby|garden|sport|swim|gym|ticket|concert|zoo/i, 'fun'],
  [/clothing|apparel|shoe|fashion|outfitter|h&m|zara|uniqlo|tailor/i, 'clothing'],
  [/loan|credit card|card payment|finance co|repayment/i, 'debt'],
];

/** The category a payee most likely belongs to: where the book already filed that payee, then a keyword, then the catch-all. */
export function guessCategory(payee, book) {
  const has = (id) => book.categories.some((category) => category.id === id);
  const words = payee.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((word) => word.length > 3).slice(0, 2).join(' ');
  const seen = words && book.transactions.find((entry) => entry.payee.toLowerCase().includes(words) && has(entry.category));
  if (seen) return seen.category;
  const hint = categoryHints.find(([pattern, id]) => pattern.test(payee) && has(id));
  if (hint) return hint[1];
  return has('other') ? 'other' : (book.categories.find((category) => category.group === 'wants') ?? book.categories[0])?.id ?? '';
}

/** True when the book already holds a transaction on that date for that amount: most likely the same purchase. */
export const alreadyInBook = (entry, book) => book.transactions.some((existing) => existing.date === entry.date && Math.abs(existing.amount - entry.amount) < 0.005);
