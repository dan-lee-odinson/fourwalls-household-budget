// Debt payoff arithmetic, kept apart from the page so it can be read and checked on its own.

import { roundCents } from './money.js';

const MONTH_LIMIT = 600;

/** Debts in the order extra money goes to them: highest rate first (avalanche) or smallest balance first (snowball). */
export function payoffOrder(debts, method) {
  return [...debts].sort((a, b) => (method === 'snowball' ? a.balance - b.balance || b.apr - a.apr : b.apr - a.apr || a.balance - b.balance));
}

/**
 * Pay every minimum each month and put `extra`, plus the minimums of debts already cleared, on the first debt in
 * order. Returns the months it takes, the interest paid, the total owed after each month and when each debt clears.
 * `finished` is false when the payments never clear the debts within 50 years.
 */
export function simulatePayoff(debts, extra, method) {
  const open = payoffOrder(debts, method)
    .filter((debt) => debt.balance > 0)
    .map((debt) => ({ ...debt }));
  const budget = open.reduce((total, debt) => total + debt.minimum, 0) + extra;
  const balances = [roundCents(open.reduce((total, debt) => total + debt.balance, 0))];
  const cleared = [];
  let interest = 0;
  let months = 0;

  while (open.some((debt) => debt.balance > 0) && months < MONTH_LIMIT) {
    months++;
    let available = budget;
    for (const debt of open) {
      if (debt.balance <= 0) continue;
      const charge = (debt.balance * debt.apr) / 100 / 12;
      interest += charge;
      debt.balance += charge;
      const payment = Math.min(debt.balance, debt.minimum, available);
      debt.balance -= payment;
      available -= payment;
    }
    for (const debt of open) {
      if (debt.balance <= 0 || available <= 0) continue;
      const payment = Math.min(debt.balance, available);
      debt.balance -= payment;
      available -= payment;
    }
    for (const debt of open) {
      if (debt.balance < 0.005 && !cleared.some((done) => done.id === debt.id)) {
        debt.balance = 0;
        cleared.push({ id: debt.id, name: debt.name, month: months });
      }
    }
    balances.push(roundCents(open.reduce((total, debt) => total + debt.balance, 0)));
  }
  return { months, interest: roundCents(interest), balances, cleared, finished: open.every((debt) => debt.balance <= 0) };
}
