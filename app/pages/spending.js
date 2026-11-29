// Spending: log a transaction, search and filter the month's list, remove a mistake, and see the month by category
// and against the five months before it.

import { columnChart } from '../charts.js';
import { dayLabel, monthLabel, monthOf, monthShort, shiftMonth, todayIso, dateInMonth } from '../dates.js';
import { escapeHtml, formatMoney, formatWhole, parseAmount, percent, sum } from '../money.js';
import { categoryById, change, household, monthSummary, newId, transactionsIn, view } from '../store.js';

const filter = { text: '', category: '' };
let formError = '';

const categoryOptions = (chosen) =>
  household.categories.map((category) => `<option value="${category.id}"${category.id === chosen ? ' selected' : ''}>${escapeHtml(category.name)}</option>`).join('');

function addForm(month) {
  const today = todayIso();
  const date = month === monthOf(today) ? today : dateInMonth(month, 1);
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Add a transaction</h2></header>
    <form id="add-transaction-form" class="form-row" novalidate>
      <label>Date<input type="date" name="date" value="${date}" required></label>
      <label class="field-wide">Paid to<input id="transaction-payee" name="payee" placeholder="Greenleaf Market" autocomplete="off" required></label>
      <label>Category<select name="category">${categoryOptions('groceries')}</select></label>
      <label>Amount<input name="amount" inputmode="decimal" placeholder="42.50" required></label>
      <button class="button">Add transaction</button>
    </form>
    ${formError ? `<p class="form-error" role="alert">${formError}</p>` : ''}
  </section>`;
}

function transactionList(month) {
  const needle = filter.text.trim().toLowerCase();
  const all = transactionsIn(month);
  const shown = all.filter((entry) => (!filter.category || entry.category === filter.category) && (!needle || entry.payee.toLowerCase().includes(needle)));
  const rows = shown
    .map((entry) => {
      const category = categoryById(entry.category);
      return `
      <tr>
        <td class="cell-date">${dayLabel(entry.date)}</td>
        <th scope="row">${escapeHtml(entry.payee)}</th>
        <td><i class="dot" style="background:${category?.color ?? '#8d93a0'}"></i>${escapeHtml(category?.name ?? 'No category')}</td>
        <td class="cell-money">${formatMoney(entry.amount)}</td>
        <td class="cell-action"><button type="button" class="text-button is-danger" data-remove-transaction="${entry.id}" aria-label="Remove ${escapeHtml(entry.payee)}, ${formatMoney(entry.amount)}">Remove</button></td>
      </tr>`;
    })
    .join('');
  const empty = all.length === 0
    ? `Nothing is logged for ${monthLabel(month)} yet. Add the first transaction above and it appears here.`
    : 'No transaction matches that search. Clear the search or choose every category.';
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>${monthLabel(month)} transactions</h2><p class="quiet">${shown.length} of ${all.length} shown, ${formatMoney(sum(shown, (entry) => entry.amount))}</p></header>
    <div class="form-row filter-row">
      <label>Search by name<input id="transaction-search" type="search" data-filter="text" value="${escapeHtml(filter.text)}" placeholder="bakery"></label>
      <label>Category<select id="transaction-category" data-filter="category"><option value="">Every category</option>${categoryOptions(filter.category)}</select></label>
    </div>
    ${rows ? `<table class="ledger ledger-transactions"><thead><tr><th scope="col">Date</th><th scope="col">Paid to</th><th scope="col">Category</th><th scope="col" class="cell-money">Amount</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="sheet-note">${empty}</p>`}
  </section>`;
}

function byCategory(month) {
  const summary = monthSummary(month);
  const rows = summary.rows
    .filter((row) => row.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .map((row) => `
      <li><span class="goal-name"><i class="dot" style="background:${row.color}"></i>${escapeHtml(row.name)}</span>
        <span>${formatMoney(row.actual)} <span class="quiet">${percent(row.actual, summary.out)}%</span></span>
        <span class="plan-bar"><i class="plan-bar-fill" style="width:${percent(row.actual, summary.rows.reduce((top, item) => Math.max(top, item.actual), 0))}%;background:${row.color}"></i></span></li>`)
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Where ${monthLabel(month)} went</h2><p class="quiet">${formatMoney(summary.out)} in all</p></header>
    ${rows ? `<ul class="goal-list">${rows}</ul>` : '<p class="sheet-note">The split by category appears once something is logged.</p>'}
  </section>`;
}

function sixMonths(month) {
  const columns = [];
  for (let back = 5; back >= 0; back--) {
    const each = shiftMonth(month, -back);
    columns.push({ label: monthShort(each), value: sum(transactionsIn(each), (entry) => entry.amount), current: back === 0 });
  }
  const earlier = columns.slice(0, 5).filter((column) => column.value > 0);
  const average = earlier.length ? sum(earlier, (column) => column.value) / earlier.length : 0;
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Six months of money out</h2></header>
    ${columnChart({ columns, width: 400, height: 210, formatY: (amount) => `$${(amount / 1000).toFixed(1)}k`, label: `Money paid out in each of the six months to ${monthLabel(month)}` })}
    <p class="sheet-note">${average ? `The five months before averaged ${formatWhole(average)}. ${monthLabel(month)} stands at ${formatWhole(columns[5].value)}.` : 'Earlier months fill in as the book grows.'}</p>
  </section>`;
}

export function render() {
  return `
  <div class="columns">
    <div class="column">${addForm(view.month)}${transactionList(view.month)}</div>
    <div class="column">${byCategory(view.month)}${sixMonths(view.month)}</div>
  </div>`;
}

export function afterRender(route) {
  if (route.rest === 'add') document.getElementById('transaction-payee')?.focus();
}

export function handle(event) {
  const target = event.target;
  if ((event.type === 'input' || event.type === 'change') && target.dataset.filter) {
    filter[target.dataset.filter] = target.value;
    return true;
  }
  if (event.type === 'click') {
    const id = target.closest('[data-remove-transaction]')?.dataset.removeTransaction;
    if (id) change((book) => (book.transactions = book.transactions.filter((entry) => entry.id !== id)));
    return false;
  }
  if (event.type === 'submit' && target.id === 'add-transaction-form') {
    event.preventDefault();
    const form = new FormData(target);
    const payee = String(form.get('payee')).trim();
    const amount = parseAmount(form.get('amount'));
    const date = String(form.get('date'));
    if (!payee || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      formError = !payee ? 'Say who was paid, such as Greenleaf Market.' : amount <= 0 ? 'Enter the amount as a number above zero, such as 42.50.' : 'Choose the date it was paid.';
      return true;
    }
    formError = '';
    view.month = monthOf(date);
    change((book) => book.transactions.push({ id: newId('transaction'), date, payee, category: String(form.get('category')), amount }));
  }
  return false;
}
