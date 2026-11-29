// Debt payoff: list what is owed, choose how much extra to pay and which debt gets it first, and see the debt-free
// date, the interest, and what the extra saves against paying minimums only.

import { lineChart } from '../charts.js';
import { addMonths, monthLabel, monthOf, todayIso } from '../dates.js';
import { escapeHtml, formatMoney, formatWhole, parseAmount, sum } from '../money.js';
import { payoffOrder, simulatePayoff } from '../payoff.js';
import { change, changeQuietly, household, newId } from '../store.js';

let formError = '';

const yearsAndMonths = (months) => {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years} ${years === 1 ? 'year' : 'years'}` : '', rest ? `${rest} ${rest === 1 ? 'month' : 'months'}` : ''].filter(Boolean).join(' ') || 'under a month';
};

function payoffResult() {
  const debts = household.debts.filter((debt) => debt.balance > 0);
  if (debts.length === 0) return '<p class="sheet-note">Nothing is owed. Add a debt and the plan is worked out here.</p>';
  const extra = household.extraDebtPayment;
  const plan = simulatePayoff(debts, extra, household.payoffOrder);
  const minimums = simulatePayoff(debts, 0, household.payoffOrder);
  if (!plan.finished) return '<p class="form-error">These payments do not cover the interest, so the balance never clears. Raise the extra payment or a minimum.</p>';
  const start = monthOf(todayIso());
  const steps = plan.cleared.map((done) => `<li><span>${escapeHtml(done.name)}</span><span class="quiet">cleared ${monthLabel(addMonths(start, done.month))}</span></li>`).join('');
  const longest = Math.max(plan.balances.length, minimums.balances.length);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((part) => Math.round((longest - 1) * part));
  const saved = minimums.finished ? minimums.interest - plan.interest : 0;
  const sooner = minimums.finished ? minimums.months - plan.months : 0;
  return `
    <div class="result-row">
      <div class="month-sum-part"><span>Debt-free in</span><b><mark>${monthLabel(addMonths(start, plan.months))}</mark></b><small>${yearsAndMonths(plan.months)} from now</small></div>
      <div class="month-sum-part"><span>Interest still to pay</span><b>${formatWhole(plan.interest)}</b><small>on ${formatWhole(plan.balances[0])} owed today</small></div>
      <div class="month-sum-part"><span>Saved by the extra</span><b class="is-under">${formatWhole(saved)}</b><small>${sooner > 0 ? `and done ${yearsAndMonths(sooner)} sooner` : 'against minimums only'}</small></div>
    </div>
    ${lineChart({
      series: [
        { values: minimums.balances, kind: 'compare' },
        { values: plan.balances, kind: 'actual' },
      ],
      xLabels: [...new Set(ticks)].map((index) => ({ index, text: monthLabel(addMonths(start, index)).replace(/([a-z]{3})[a-z]* /i, '$1 ') })),
      label: `Total owed month by month: this plan clears it in ${yearsAndMonths(plan.months)}, minimums only in ${yearsAndMonths(minimums.months)}`,
      height: 220,
    })}
    <p class="chart-key"><span class="key-actual">This plan</span><span class="key-compare">Minimums only</span></p>
    <ol class="clear-list">${steps}</ol>`;
}

function planSheet() {
  const method = household.payoffOrder;
  const first = payoffOrder(household.debts.filter((debt) => debt.balance > 0), method)[0];
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Your payoff plan</h2></header>
    <div class="form-row">
      <label class="field-wide">Extra each month on top of the minimums: <output id="extra-output">${formatMoney(household.extraDebtPayment)}</output>
        <input id="extra-payment" type="range" min="0" max="800" step="5" value="${household.extraDebtPayment}" data-extra></label>
      <fieldset class="choice">
        <legend class="label">The extra goes to</legend>
        <label class="check-row"><input type="radio" name="order" value="avalanche"${method === 'avalanche' ? ' checked' : ''}>The highest interest rate first</label>
        <label class="check-row"><input type="radio" name="order" value="snowball"${method === 'snowball' ? ' checked' : ''}>The smallest balance first</label>
      </fieldset>
    </div>
    ${first ? `<p class="sheet-note">Every debt gets its minimum. The extra goes to <strong>${escapeHtml(first.name)}</strong> first, then rolls on to the next debt with the freed-up minimum.</p>` : ''}
    <div id="payoff-result">${payoffResult()}</div>
  </section>`;
}

function debtsSheet() {
  const rows = household.debts
    .map((debt) => `
      <tr>
        <th scope="row"><input id="debt-name-${debt.id}" data-debt="${debt.id}" data-field="name" value="${escapeHtml(debt.name)}" aria-label="Name of the debt"></th>
        <td class="cell-field" data-label="Balance"><input id="debt-balance-${debt.id}" data-debt="${debt.id}" data-field="balance" inputmode="decimal" value="${debt.balance}" aria-label="Balance of ${escapeHtml(debt.name)}"></td>
        <td class="cell-field cell-narrow" data-label="Rate %"><input id="debt-apr-${debt.id}" data-debt="${debt.id}" data-field="apr" inputmode="decimal" value="${debt.apr}" aria-label="Interest rate of ${escapeHtml(debt.name)}, percent a year"></td>
        <td class="cell-field" data-label="Minimum"><input id="debt-minimum-${debt.id}" data-debt="${debt.id}" data-field="minimum" inputmode="decimal" value="${debt.minimum}" aria-label="Minimum monthly payment on ${escapeHtml(debt.name)}"></td>
        <td class="cell-action"><button type="button" class="text-button is-danger" data-remove-debt="${debt.id}" aria-label="Remove ${escapeHtml(debt.name)}">Remove</button></td>
      </tr>`)
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>What you owe</h2><p class="quiet">${formatMoney(sum(household.debts, (debt) => debt.balance))} across ${household.debts.length} debts</p></header>
    ${rows ? `<table class="ledger ledger-fields ledger-debts"><thead><tr><th scope="col">Debt</th><th scope="col">Balance</th><th scope="col">Rate %</th><th scope="col">Minimum</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : ''}
    <form id="add-debt" class="form-row form-inline" novalidate>
      <label class="field-wide">New debt<input id="debt-new-name" name="name" placeholder="Store card" autocomplete="off"></label>
      <label>Balance<input name="balance" inputmode="decimal" placeholder="900"></label>
      <label>Rate % a year<input name="apr" inputmode="decimal" placeholder="19.9"></label>
      <label>Minimum<input name="minimum" inputmode="decimal" placeholder="35"></label>
      <button class="button button-quiet">Add debt</button>
    </form>
    ${formError ? `<p class="form-error" role="alert">${formError}</p>` : ''}
    <p class="sheet-note">Not sure which order suits you? <a href="#/guides/snowball-or-avalanche">Read snowball or avalanche</a></p>
  </section>`;
}

export function render() {
  return `
  <div class="columns">
    <div class="column">${planSheet()}</div>
    <div class="column">${debtsSheet()}</div>
  </div>`;
}

export function handle(event) {
  const target = event.target;
  if (event.type === 'input' && 'extra' in target.dataset) {
    changeQuietly((book) => (book.extraDebtPayment = Number(target.value)));
    document.getElementById('extra-output').textContent = formatMoney(household.extraDebtPayment);
    document.getElementById('payoff-result').innerHTML = payoffResult();
    return false;
  }
  if (event.type === 'change') {
    if (target.name === 'order') change((book) => (book.payoffOrder = target.value));
    if (target.dataset.debt) {
      change((book) => {
        const debt = book.debts.find((item) => item.id === target.dataset.debt);
        debt[target.dataset.field] = target.dataset.field === 'name' ? target.value.trim() || 'Debt' : Math.max(0, parseAmount(target.value));
      });
    }
    return false;
  }
  if (event.type === 'click') {
    const id = target.closest('[data-remove-debt]')?.dataset.removeDebt;
    if (id) change((book) => (book.debts = book.debts.filter((debt) => debt.id !== id)));
    return false;
  }
  if (event.type === 'submit' && target.id === 'add-debt') {
    event.preventDefault();
    const form = new FormData(target);
    const name = String(form.get('name')).trim();
    const balance = parseAmount(form.get('balance'));
    if (!name || balance <= 0) {
      formError = !name ? 'Name the debt, such as Store card.' : 'Enter the balance as a number above zero.';
      return true;
    }
    formError = '';
    change((book) => book.debts.push({ id: newId('debt'), name, balance, apr: Math.max(0, parseAmount(form.get('apr'))), minimum: Math.max(0, parseAmount(form.get('minimum'))) }));
  }
  return false;
}
