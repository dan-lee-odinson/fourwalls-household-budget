// Bills calendar: the month as a grid with each bill on its due day, a tick list to mark bills paid, and a form to
// add a bill that comes round every month.

import { dayLabel, dayOf, daysInMonth, dueInWords, monthLabel, monthOf, parseIso, todayIso } from '../dates.js';
import { escapeHtml, formatMoney, formatWhole, parseAmount, sum } from '../money.js';
import { billsIn, change, household, newId, view } from '../store.js';

let formError = '';
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function calendar(month, bills) {
  const today = todayIso();
  const lead = (parseIso(`${month}-01`).getDay() + 6) % 7;
  let cells = weekdays.map((name) => `<div class="calendar-weekday">${name}</div>`).join('');
  cells += '<div class="calendar-blank"></div>'.repeat(lead);
  for (let day = 1; day <= daysInMonth(month); day++) {
    const due = bills.filter((bill) => dayOf(bill.date) === day);
    const isToday = month === monthOf(today) && day === dayOf(today);
    const chips = due
      .map((bill) => `<span class="bill-chip${bill.isPaid ? ' is-paid' : ''}" title="${escapeHtml(bill.name)}, ${formatMoney(bill.amount)}${bill.isPaid ? ', paid' : ''}"><span>${escapeHtml(bill.name)}</span><b>${formatWhole(bill.amount)}</b></span>`)
      .join('');
    cells += `<div class="calendar-day${isToday ? ' is-today' : ''}${due.length ? ' has-bills' : ''}"><span class="calendar-date">${day}${isToday ? ' <small>today</small>' : ''}</span>${chips}</div>`;
  }
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>${monthLabel(month)} at a glance</h2><p class="chart-key"><span class="key-due">Still to pay</span><span class="key-paid">Paid</span></p></header>
    <div class="calendar" role="img" aria-label="Calendar of ${monthLabel(month)} with ${bills.length} bills on their due days">${cells}</div>
  </section>`;
}

function billList(month, bills) {
  const paid = bills.filter((bill) => bill.isPaid);
  const rows = bills
    .map((bill) => {
      const late = !bill.isPaid && bill.date < todayIso();
      return `
      <li class="bill-row${bill.isPaid ? ' is-paid' : ''}">
        <label class="check-row"><input type="checkbox" data-paid="${bill.id}"${bill.isPaid ? ' checked' : ''}>
          <span class="due-name">${escapeHtml(bill.name)}<small class="${late ? 'is-over' : ''}">${dayLabel(bill.date)}, ${bill.isPaid ? 'paid' : late ? `late, due ${dueInWords(bill.date)}` : `due ${dueInWords(bill.date)}`}${bill.autopay ? ', automatic' : ''}</small></span></label>
        <b>${formatMoney(bill.amount)}</b>
        <button type="button" class="text-button is-danger" data-remove-bill="${bill.id}" aria-label="Remove the ${escapeHtml(bill.name)} bill">Remove</button>
      </li>`;
    })
    .join('');
  const total = sum(bills, (bill) => bill.amount);
  const paidTotal = sum(paid, (bill) => bill.amount);
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Tick off what is paid</h2><p class="quiet">${paid.length} of ${bills.length} paid</p></header>
    ${rows ? `<ul class="bill-list">${rows}</ul>
    <p class="sheet-total"><span>Still to pay in ${monthLabel(month)}</span><b><mark>${formatMoney(total - paidTotal)}</mark></b></p>
    <p class="sheet-note">${formatMoney(paidTotal)} of ${formatMoney(total)} in bills is paid. Bills come round on the same day every month.</p>` : '<p class="sheet-note">No bills yet. Add rent, power, phones and anything else that comes round monthly.</p>'}
  </section>`;
}

function addForm() {
  const options = household.categories.map((category) => `<option value="${category.id}">${escapeHtml(category.name)}</option>`).join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Add a monthly bill</h2></header>
    <form id="add-bill" class="form-row" novalidate>
      <label class="field-wide">Bill<input id="bill-name" name="name" placeholder="Council tax" autocomplete="off"></label>
      <label>Day of the month<input name="day" type="number" min="1" max="31" placeholder="14"></label>
      <label>Amount<input name="amount" inputmode="decimal" placeholder="86.00"></label>
      <label>Category<select name="category">${options}</select></label>
      <label class="check-row field-check"><input type="checkbox" name="autopay">Paid automatically</label>
      <button class="button">Add bill</button>
    </form>
    ${formError ? `<p class="form-error" role="alert">${formError}</p>` : ''}
  </section>`;
}

export function render() {
  const bills = billsIn(view.month);
  return `
  <div class="columns">
    <div class="column">${calendar(view.month, bills)}${addForm()}</div>
    <div class="column">${billList(view.month, bills)}</div>
  </div>`;
}

export function handle(event) {
  const target = event.target;
  if (event.type === 'change' && target.dataset.paid) {
    change((book) => {
      const bill = book.bills.find((item) => item.id === target.dataset.paid);
      bill.paid = { ...bill.paid, [view.month]: target.checked };
    });
    return false;
  }
  if (event.type === 'click') {
    const id = target.closest('[data-remove-bill]')?.dataset.removeBill;
    if (id) change((book) => (book.bills = book.bills.filter((bill) => bill.id !== id)));
    return false;
  }
  if (event.type === 'submit' && target.id === 'add-bill') {
    event.preventDefault();
    const form = new FormData(target);
    const name = String(form.get('name')).trim();
    const day = Number(form.get('day'));
    const amount = parseAmount(form.get('amount'));
    if (!name || !(day >= 1 && day <= 31) || amount <= 0) {
      formError = !name ? 'Name the bill, such as Council tax.' : amount <= 0 ? 'Enter the amount as a number above zero.' : 'Give the day of the month it is due, from 1 to 31.';
      return true;
    }
    formError = '';
    change((book) => book.bills.push({ id: newId('bill'), name, day, amount, category: String(form.get('category')), autopay: form.get('autopay') === 'on', paid: {} }));
  }
  return false;
}
