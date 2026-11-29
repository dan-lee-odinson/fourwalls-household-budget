// The household the site opens with: two earners, two children, a rented flat. It is built around today's date, so the
// current month is always part-way through and the five months before it are complete. Loaded only when nothing is saved.

import { dateInMonth, dayOf, monthOf, shiftMonth } from './dates.js';
import { roundCents } from './money.js';

const categories = [
  { id: 'rent', name: 'Rent', group: 'needs', planned: 1850, color: '#1d3fc4' },
  { id: 'groceries', name: 'Groceries', group: 'needs', planned: 780, color: '#0f8a7e' },
  { id: 'utilities', name: 'Utilities', group: 'needs', planned: 265, color: '#5d6675' },
  { id: 'transport', name: 'Transport', group: 'needs', planned: 340, color: '#d98a14' },
  { id: 'childcare', name: 'Childcare', group: 'needs', planned: 520, color: '#c2476f' },
  { id: 'insurance', name: 'Insurance', group: 'needs', planned: 150, color: '#3b7dd8' },
  { id: 'phone', name: 'Phones', group: 'needs', planned: 95, color: '#7a8b2e' },
  { id: 'health', name: 'Health', group: 'needs', planned: 80, color: '#2f9e5b' },
  { id: 'eatingout', name: 'Eating out', group: 'wants', planned: 180, color: '#e0623a' },
  { id: 'fun', name: 'Fun and hobbies', group: 'wants', planned: 150, color: '#b8860b' },
  { id: 'clothing', name: 'Clothing', group: 'wants', planned: 110, color: '#8a5a2b' },
  { id: 'subscriptions', name: 'Subscriptions', group: 'wants', planned: 46, color: '#4c9aa8' },
  { id: 'other', name: 'Everything else', group: 'wants', planned: 60, color: '#8d93a0' },
  { id: 'emergency', name: 'Emergency fund', group: 'future', planned: 500, color: '#16181d' },
  { id: 'holiday', name: 'Holiday fund', group: 'future', planned: 250, color: '#39424e' },
  { id: 'boiler', name: 'Boiler fund', group: 'future', planned: 150, color: '#59616d' },
  { id: 'debt', name: 'Debt payments', group: 'future', planned: 705, color: '#c8321f' },
];

// One month of spending: [day, payee, category, amount, varies month to month?]
const monthPattern = [
  [1, 'Rent, Alder Street flat', 'rent', 1850],
  [2, 'Transfer to emergency fund', 'emergency', 500],
  [2, 'Transfer to holiday fund', 'holiday', 250],
  [2, 'Transfer to boiler fund', 'boiler', 150],
  [2, 'Greenleaf Market', 'groceries', 96.42, true],
  [3, 'Fuel, Harbour Road', 'transport', 52.1, true],
  [4, 'Family swim passes', 'fun', 28],
  [5, 'Car loan', 'debt', 310],
  [5, 'Corner bakery', 'groceries', 14.8, true],
  [6, 'Noodle bar', 'eatingout', 38.6, true],
  [7, 'Monthly bus pass', 'transport', 64],
  [8, 'Greenleaf Market', 'groceries', 121.17, true],
  [8, 'Music streaming', 'subscriptions', 11.99],
  [9, 'Electricity', 'utilities', 118.4, true],
  [10, 'Cinema, four tickets', 'fun', 36.5, true],
  [11, 'Fish stall', 'groceries', 23.5, true],
  [11, 'Pharmacy', 'health', 23.15, true],
  [12, 'Internet', 'utilities', 65],
  [12, 'School shoes', 'clothing', 54, true],
  [13, 'Bulk barn', 'groceries', 58.36, true],
  [13, 'Pizza night', 'eatingout', 44.2, true],
  [14, 'Fuel, Harbour Road', 'transport', 48.75, true],
  [15, 'Two phone plans', 'phone', 95],
  [16, 'Little Oaks after-school club', 'childcare', 520],
  [16, 'Greenleaf Market', 'groceries', 104.93, true],
  [17, 'Board game', 'fun', 34.99, true],
  [18, 'Parking, station', 'transport', 12],
  [18, 'Cloud storage', 'subscriptions', 2.99],
  [19, 'Water', 'utilities', 48.2],
  [19, 'Dentist co-pay', 'health', 40],
  [20, 'Student loan', 'debt', 145],
  [20, 'Farm box', 'groceries', 42],
  [20, 'Winter coat', 'clothing', 45, true],
  [21, 'Coffee and cake', 'eatingout', 17.9, true],
  [22, 'Car insurance', 'insurance', 132],
  [22, 'Greenleaf Market', 'groceries', 118.64, true],
  [23, 'Fuel, Harbour Road', 'transport', 55.3, true],
  [24, 'Gas', 'utilities', 61.75, true],
  [25, 'Garden centre', 'fun', 41.2, true],
  [26, 'Film streaming', 'subscriptions', 22.99],
  [26, 'Greenleaf Market', 'groceries', 87.25, true],
  [27, 'Birthday dinner', 'eatingout', 96, true],
  [27, 'Bike repair', 'transport', 38, true],
  [24, 'Post office', 'other', 9.6, true],
  [15, 'Key cutting', 'other', 14, true],
  [28, 'Credit card payment', 'debt', 250],
  [28, 'Corner bakery', 'groceries', 12.4, true],
  [30, "Renter's insurance", 'insurance', 18],
];

const bills = [
  { id: 'bill-rent', name: 'Rent', day: 1, amount: 1850, category: 'rent', autopay: false },
  { id: 'bill-car-loan', name: 'Car loan', day: 5, amount: 310, category: 'debt', autopay: true },
  { id: 'bill-electric', name: 'Electricity', day: 9, amount: 118.4, category: 'utilities', autopay: true },
  { id: 'bill-internet', name: 'Internet', day: 12, amount: 65, category: 'utilities', autopay: true },
  { id: 'bill-phones', name: 'Two phone plans', day: 15, amount: 95, category: 'phone', autopay: true },
  { id: 'bill-childcare', name: 'After-school club', day: 16, amount: 520, category: 'childcare', autopay: false },
  { id: 'bill-water', name: 'Water', day: 19, amount: 48.2, category: 'utilities', autopay: true },
  { id: 'bill-student-loan', name: 'Student loan', day: 20, amount: 145, category: 'debt', autopay: true },
  { id: 'bill-car-insurance', name: 'Car insurance', day: 22, amount: 132, category: 'insurance', autopay: true },
  { id: 'bill-gas', name: 'Gas', day: 24, amount: 61.75, category: 'utilities', autopay: false },
  { id: 'bill-streaming', name: 'Film streaming', day: 26, amount: 22.99, category: 'subscriptions', autopay: true },
  { id: 'bill-card', name: 'Credit card payment', day: 28, amount: 250, category: 'debt', autopay: false },
  { id: 'bill-renters', name: "Renter's insurance", day: 30, amount: 18, category: 'insurance', autopay: true },
];

/** A repeatable number from 0 to 1 for a label, so earlier months differ from each other but never between visits. */
function steadyFraction(label) {
  let hash = 2166136261;
  for (const char of label) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash >>> 0) % 1000) / 1000;
}

function monthTransactions(month, lastDay, exact) {
  return monthPattern
    .filter(([day]) => day <= lastDay)
    .map(([day, payee, category, amount, varies], index) => ({
      id: `seed-${month}-${index}`,
      date: dateInMonth(month, day),
      payee,
      category,
      amount: exact || !varies ? amount : roundCents(amount * (0.82 + 0.36 * steadyFraction(`${month}/${index}`))),
    }));
}

export function demoHousehold(today) {
  const thisMonth = monthOf(today);
  const transactions = monthTransactions(thisMonth, dayOf(today), true);
  const paidMonths = {};
  for (let back = 1; back <= 5; back++) {
    const month = shiftMonth(thisMonth, -back);
    transactions.push(...monthTransactions(month, 31, false));
    paidMonths[month] = true;
  }
  return {
    version: 1,
    isExample: true,
    name: 'The Alder Street household',
    income: [
      { id: 'income-ana', source: "Ana's salary", amount: 3650, day: 1 },
      { id: 'income-jordan', source: "Jordan's salary", amount: 2830, day: 15 },
    ],
    categories: categories.map((category) => ({ ...category })),
    transactions,
    bills: bills.map((bill) => ({ ...bill, paid: { ...paidMonths, ...(bill.day <= dayOf(today) ? { [thisMonth]: true } : {}) } })),
    goals: [
      { id: 'goal-emergency', name: 'Emergency fund', target: 12000, saved: 7350, monthly: 500 },
      { id: 'goal-holiday', name: 'Summer holiday', target: 3200, saved: 1450, monthly: 250 },
      { id: 'goal-boiler', name: 'New boiler', target: 4500, saved: 900, monthly: 150 },
    ],
    debts: [
      { id: 'debt-card', name: 'Credit card', balance: 3180, apr: 22.9, minimum: 95 },
      { id: 'debt-car', name: 'Car loan', balance: 8940, apr: 6.4, minimum: 310 },
      { id: 'debt-student', name: 'Student loan', balance: 11600, apr: 4.9, minimum: 145 },
    ],
    extraDebtPayment: 155,
    payoffOrder: 'avalanche',
    split: { method: 'income', customShare: 60 },
    reviews: {},
  };
}

/** A household with the same categories and nothing logged, for someone starting their own book. */
export function emptyHousehold() {
  return {
    version: 1,
    name: 'Our household',
    income: [{ id: 'income-1', source: 'Take-home pay', amount: 0, day: 1 }],
    categories: categories.map((category) => ({ ...category, planned: 0 })),
    transactions: [],
    bills: [],
    goals: [],
    debts: [],
    extraDebtPayment: 0,
    payoffOrder: 'avalanche',
    split: { method: 'income', customShare: 50 },
    reviews: {},
  };
}
