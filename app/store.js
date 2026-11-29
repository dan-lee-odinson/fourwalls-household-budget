// The household's book: loaded from this browser's storage (or the starting household), changed through change(),
// saved after every change, and read by the pages through the selectors below. Nothing leaves the browser.

import { dateInMonth, dayOf, daysBetween, daysInMonth, monthOf, shiftMonth, todayIso } from './dates.js';
import { roundCents, sum } from './money.js';

const STORAGE_KEY = 'fourwalls.household.v1';
const listeners = new Set();

export let household = null;
export const view = { month: monthOf(todayIso()) };

export async function loadHousehold() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    saved = null;
  }
  if (saved && saved.version === 1) household = saved;
  else household = (await import('./seed.js')).demoHousehold(todayIso());
  return household;
}

function saveHousehold() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(household));
  } catch {
    // Private windows may refuse storage: the book still works until the tab closes.
  }
}

const announce = () => listeners.forEach((listener) => listener());
export const onChange = (listener) => listeners.add(listener);

/** Change the book: `mutate` edits the household in place, then it is saved and every page is told. */
export function change(mutate) {
  mutate(household);
  saveHousehold();
  announce();
}

/** Change and save the book without redrawing, for a control (a slider mid-drag) that updates its own corner of the page. */
export function changeQuietly(mutate) {
  mutate(household);
  saveHousehold();
}

export function replaceHousehold(next) {
  household = next;
  saveHousehold();
  announce();
}

export function showMonth(month) {
  view.month = month;
  announce();
}

let idCounter = 0;
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${(idCounter++).toString(36)}`;

// ---- selectors ----

export const groupNames = { needs: 'Needs', wants: 'Wants', future: 'Savings and debt' };
export const categoryById = (id) => household.categories.find((category) => category.id === id);
export const monthlyIncome = () => sum(household.income, (pay) => pay.amount);
export const plannedTotal = () => sum(household.categories, (category) => category.planned);

export const transactionsIn = (month) =>
  household.transactions.filter((entry) => entry.date.startsWith(month)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export function spentByCategory(month) {
  const totals = new Map(household.categories.map((category) => [category.id, 0]));
  for (const entry of transactionsIn(month)) totals.set(entry.category, roundCents((totals.get(entry.category) ?? 0) + entry.amount));
  return totals;
}

/** How far through `month` today is, from 0 (not started) to 1 (over). */
export function monthProgress(month, today = todayIso()) {
  const current = monthOf(today);
  if (month < current) return 1;
  if (month > current) return 0;
  return dayOf(today) / daysInMonth(month);
}

/** The month in five figures and a table: money in, spent, set aside, left, and each category against its plan. */
export function monthSummary(month) {
  const spent = spentByCategory(month);
  const rows = household.categories.map((category) => {
    const actual = spent.get(category.id) ?? 0;
    return { ...category, actual, remaining: roundCents(category.planned - actual), used: category.planned > 0 ? actual / category.planned : actual > 0 ? 2 : 0 };
  });
  const income = monthlyIncome();
  const everyday = sum(rows.filter((row) => row.group !== 'future'), (row) => row.actual);
  const setAside = sum(rows.filter((row) => row.group === 'future'), (row) => row.actual);
  const planned = plannedTotal();
  return { income, everyday, setAside, out: roundCents(everyday + setAside), left: roundCents(income - everyday - setAside), planned, unassigned: roundCents(income - planned), rows };
}

/** Every bill as it falls in `month`: its date there and whether it is ticked as paid. */
export function billsIn(month) {
  return household.bills
    .map((bill) => ({ ...bill, date: dateInMonth(month, bill.day), isPaid: Boolean(bill.paid?.[month]), month }))
    .sort((a, b) => a.day - b.day);
}

/** Unpaid bills from today to `days` ahead, running into next month when the window does. */
export function billsDueSoon(days, today = todayIso()) {
  const month = monthOf(today);
  return [...billsIn(month), ...billsIn(shiftMonth(month, 1))]
    .filter((bill) => !bill.isPaid && daysBetween(today, bill.date) <= days && (bill.month === month || daysBetween(today, bill.date) >= 0))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Months until a goal is met at its monthly amount, or null when nothing is being added. */
export function monthsToGoal(goal) {
  const short = goal.target - goal.saved;
  if (short <= 0) return 0;
  return goal.monthly > 0 ? Math.ceil(short / goal.monthly) : null;
}
