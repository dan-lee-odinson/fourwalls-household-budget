// Budget planner: the pay coming in, a planned amount for every category (edited in place), what has been spent
// against each, the money not yet given a job, and the plan's split set beside the 50/30/20 guide.

import { planBar } from '../charts.js';
import { monthLabel } from '../dates.js';
import { escapeHtml, formatMoney, formatWhole, parseAmount, percent, sum } from '../money.js';
import { change, groupNames, household, monthProgress, monthSummary, newId, view } from '../store.js';

const guideShare = { needs: 50, wants: 30, future: 20 };
let formError = '';

function incomeSheet(summary) {
  const rows = household.income
    .map((pay) => `
      <tr>
        <td><input id="income-source-${pay.id}" data-income-source="${pay.id}" value="${escapeHtml(pay.source)}" aria-label="Where this pay comes from"></td>
        <td class="cell-field"><input id="income-amount-${pay.id}" data-income-amount="${pay.id}" inputmode="decimal" value="${pay.amount}" aria-label="Take-home amount for ${escapeHtml(pay.source)}"></td>
        <td class="cell-action"><button type="button" class="text-button is-danger" data-remove-income="${pay.id}" aria-label="Remove ${escapeHtml(pay.source)}">Remove</button></td>
      </tr>`)
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Take-home pay each month</h2><button type="button" class="text-button" data-action="add-income">Add a pay day</button></header>
    <table class="ledger ledger-fields"><tbody>${rows}</tbody>
      <tfoot><tr><th scope="row">Money in</th><td class="cell-money">${formatMoney(summary.income)}</td><td></td></tr></tfoot></table>
  </section>`;
}

function planSheet(summary, month) {
  const pace = monthProgress(month);
  let body = '';
  for (const group of Object.keys(groupNames)) {
    const rows = summary.rows.filter((row) => row.group === group);
    body += `<tr class="group-row"><th scope="rowgroup" colspan="5">${groupNames[group]} <span class="quiet">${formatMoney(sum(rows, (row) => row.planned))} planned</span></th></tr>`;
    for (const row of rows) {
      const unused = row.actual === 0 && !household.bills.some((bill) => bill.category === row.id);
      body += `
      <tr>
        <th scope="row"><i class="dot" style="background:${row.color}"></i>${escapeHtml(row.name)}${unused ? ` <button type="button" class="text-button is-danger" data-remove-category="${row.id}">Remove</button>` : ''}</th>
        <td class="cell-field"><input id="plan-${row.id}" data-plan="${row.id}" inputmode="decimal" value="${row.planned}" aria-label="Planned for ${escapeHtml(row.name)}"></td>
        <td class="cell-money">${formatMoney(row.actual)}</td>
        <td class="cell-bar">${planBar(row.actual, row.planned, row.group === 'future' ? 0 : pace)}</td>
        <td class="cell-money ${row.remaining < 0 ? 'is-over' : ''}">${row.remaining < 0 ? `${formatMoney(-row.remaining)} over` : `${formatMoney(row.remaining)} left`}</td>
      </tr>`;
    }
  }
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>The plan for ${monthLabel(month)}</h2><p class="quiet">Change a planned amount and the sums follow.</p></header>
    <table class="ledger ledger-stack ledger-plan">
      <thead><tr><th scope="col">Category</th><th scope="col" class="cell-field">Planned</th><th scope="col" class="cell-money">Spent</th><th scope="col"><span class="quiet">Black tick: an even pace</span></th><th scope="col" class="cell-money">Left</th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot><tr><th scope="row">Whole plan</th><td class="cell-field cell-money">${formatMoney(summary.planned)}</td><td class="cell-money">${formatMoney(summary.out)}</td><td></td><td class="cell-money">${formatMoney(summary.planned - summary.out)} left</td></tr></tfoot>
    </table>
    <form id="add-category" class="form-row form-inline" novalidate>
      <label>New category<input id="new-category-name" name="name" placeholder="Pet care" autocomplete="off"></label>
      <label>Kind<select name="group"><option value="needs">Need</option><option value="wants">Want</option><option value="future">Savings or debt</option></select></label>
      <label>Planned each month<input name="planned" inputmode="decimal" placeholder="60"></label>
      <button class="button button-quiet">Add category</button>
    </form>
    ${formError ? `<p class="form-error" role="alert">${formError}</p>` : ''}
  </section>`;
}

function unassignedSheet(summary) {
  const spare = summary.unassigned;
  const target = household.categories.find((category) => category.id === 'emergency') ?? household.categories.find((category) => category.group === 'future');
  let advice = 'Every dollar of take-home pay has a job this month.';
  let action = '';
  if (spare > 0) {
    advice = `${formatMoney(spare)} of this month's pay has no job yet. Money without a job gets spent without a decision.`;
    if (target) action = `<button type="button" class="button" data-action="assign-spare">Put ${formatMoney(spare)} into ${escapeHtml(target.name)}</button>`;
  } else if (spare < 0) {
    advice = `The plan is ${formatMoney(-spare)} more than the pay coming in. Lower a planned amount until this reaches zero.`;
  }
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Money without a job</h2></header>
    <p class="big-figure"><mark class="${spare < 0 ? 'mark-over' : ''}">${formatMoney(spare)}</mark></p>
    <p class="sum-line"><span>${formatMoney(summary.income)} in</span><span>&minus; ${formatMoney(summary.planned)} planned</span></p>
    <p class="sheet-note">${advice}</p>
    ${action}
  </section>`;
}

function splitSheet(summary) {
  const rows = Object.keys(groupNames)
    .map((group) => {
      const planned = sum(summary.rows.filter((row) => row.group === group), (row) => row.planned);
      const share = percent(planned, summary.income);
      const gap = share - guideShare[group];
      const verdict = Math.abs(gap) <= 3 ? 'on the guide' : `${Math.abs(gap)} points ${gap > 0 ? 'above' : 'below'}`;
      return `
      <li><span class="split-name">${groupNames[group]}<small>guide ${guideShare[group]}%, ${verdict}</small></span>
        <b>${share}%</b>
        <span class="plan-bar plan-bar-guide"><i class="plan-bar-fill" style="width:${Math.min(100, share)}%"></i><i class="plan-bar-pace" style="left:${guideShare[group]}%"></i></span></li>`;
    })
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Your split beside 50/30/20</h2><a href="#/guides/fifty-thirty-twenty">Read the guide</a></header>
    <ul class="goal-list">${rows}</ul>
    <p class="sheet-note">The black tick marks the guide. With rent and childcare in the plan, needs above 50% is common; the share going to savings and debt is the one to protect.</p>
  </section>`;
}

export function render() {
  const summary = monthSummary(view.month);
  return `
  <div class="columns">
    <div class="column">${planSheet(summary, view.month)}</div>
    <div class="column">${unassignedSheet(summary)}${incomeSheet(summary)}${splitSheet(summary)}</div>
  </div>`;
}

export function handle(event) {
  const target = event.target;
  if (event.type === 'change') {
    const { plan, incomeAmount, incomeSource } = target.dataset;
    if (plan) change((book) => (book.categories.find((category) => category.id === plan).planned = Math.max(0, parseAmount(target.value))));
    if (incomeAmount) change((book) => (book.income.find((pay) => pay.id === incomeAmount).amount = Math.max(0, parseAmount(target.value))));
    if (incomeSource) change((book) => (book.income.find((pay) => pay.id === incomeSource).source = target.value.trim() || 'Pay'));
    return false;
  }
  if (event.type === 'click') {
    const button = target.closest('button');
    if (!button) return false;
    const { action, removeIncome, removeCategory } = button.dataset;
    if (action === 'add-income') change((book) => book.income.push({ id: newId('income'), source: 'Other income', amount: 0, day: 1 }));
    if (action === 'assign-spare') {
      const spare = monthSummary(view.month).unassigned;
      change((book) => {
        const category = book.categories.find((item) => item.id === 'emergency') ?? book.categories.find((item) => item.group === 'future');
        category.planned = parseAmount(category.planned + spare);
      });
    }
    if (removeIncome) change((book) => (book.income = book.income.filter((pay) => pay.id !== removeIncome)));
    if (removeCategory) change((book) => (book.categories = book.categories.filter((category) => category.id !== removeCategory)));
    return false;
  }
  if (event.type === 'submit' && target.id === 'add-category') {
    event.preventDefault();
    const form = new FormData(target);
    const name = String(form.get('name')).trim();
    if (!name) {
      formError = 'Give the category a name, such as Pet care.';
      return true;
    }
    formError = '';
    const palette = ['#1d3fc4', '#0f8a7e', '#d98a14', '#c2476f', '#2f9e5b', '#e0623a', '#5d6675'];
    change((book) =>
      book.categories.push({ id: newId('category'), name, group: String(form.get('group')), planned: Math.max(0, parseAmount(form.get('planned'))), color: palette[book.categories.length % palette.length] }),
    );
  }
  return false;
}
