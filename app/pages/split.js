// Fair split: divide the household's shared costs between its earners in proportion to income, in equal parts, or by
// a share you set, and see what each person pays and keeps.

import { escapeHtml, formatMoney, parseAmount, percent, roundCents, sum } from '../money.js';
import { change, changeQuietly, household, monthlyIncome } from '../store.js';

const plannedNeeds = () => sum(household.categories.filter((category) => category.group === 'needs'), (category) => category.planned);
const sharedCosts = () => household.split.shared ?? plannedNeeds();

/** Each earner's fraction of the shared costs under the chosen method. */
function shares() {
  const earners = household.income;
  const total = monthlyIncome();
  const { method, customShare } = household.split;
  if (method === 'custom' && earners.length === 2) return [customShare / 100, 1 - customShare / 100];
  if (method === 'income' && total > 0) return earners.map((earner) => earner.amount / total);
  return earners.map(() => 1 / earners.length);
}

function resultTable() {
  const costs = sharedCosts();
  const fractions = shares();
  const rows = household.income
    .map((earner, index) => {
      const pays = roundCents(costs * fractions[index]);
      const keeps = roundCents(earner.amount - pays);
      return `
      <tr>
        <th scope="row">${escapeHtml(earner.source)}</th>
        <td class="cell-money">${formatMoney(earner.amount)}</td>
        <td class="cell-money">${Math.round(fractions[index] * 100)}%</td>
        <td class="cell-money"><mark>${formatMoney(pays)}</mark></td>
        <td class="cell-money ${keeps < 0 ? 'is-over' : ''}">${formatMoney(keeps)} <span class="quiet">${percent(Math.max(0, keeps), earner.amount)}% of pay</span></td>
      </tr>`;
    })
    .join('');
  return `
    <table class="ledger ledger-stack ledger-split">
      <thead><tr><th scope="col">Earner</th><th scope="col" class="cell-money">Take-home</th><th scope="col" class="cell-money">Share</th><th scope="col" class="cell-money">Pays in</th><th scope="col" class="cell-money">Keeps</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th scope="row">Household</th><td class="cell-money">${formatMoney(monthlyIncome())}</td><td class="cell-money">100%</td><td class="cell-money">${formatMoney(costs)}</td><td class="cell-money">${formatMoney(monthlyIncome() - costs)}</td></tr></tfoot>
    </table>
    <p class="sheet-note">${verdict()}</p>`;
}

function verdict() {
  const { method } = household.split;
  if (household.income.length < 2) return 'Add a second pay day in the budget planner to split costs between two people.';
  if (method === 'income') return 'In proportion to income, each person gives up the same slice of their pay, so the lower earner is not squeezed.';
  if (method === 'equal') return 'Equal parts are simple, and fair when pay is close. When it is not, the lower earner keeps a much smaller slice of their pay.';
  return 'A share you set suits a household where one person covers something outside this list, such as childcare hours or a car.';
}

export function render() {
  const { method, customShare } = household.split;
  const two = household.income.length === 2;
  const choice = (value, label) => `<label class="check-row"><input type="radio" name="method" value="${value}"${method === value ? ' checked' : ''}>${label}</label>`;
  const earners = household.income
    .map((earner) => `<label>${escapeHtml(earner.source)}<input id="split-income-${earner.id}" data-income="${earner.id}" inputmode="decimal" value="${earner.amount}"></label>`)
    .join('');
  return `
  <div class="columns">
    <div class="column">
      <section class="sheet">
        <header class="sheet-head"><h2>Who pays what towards shared costs</h2></header>
        <div id="split-result">${resultTable()}</div>
      </section>
      <section class="sheet prose">
        <h2>Why split by income</h2>
        <p>Two people earning ${household.income.slice(0, 2).map((earner) => formatMoney(earner.amount)).join(' and ')} who split ${formatMoney(sharedCosts())} down the middle pay the same dollars but not the same share of their pay. Splitting in proportion keeps the sacrifice equal: each gives the same percentage, and each keeps personal money in step with what they earn.</p>
        <p>Whichever way you choose, pay the shared costs from one joint account. Each person sends their amount on pay day, the bills leave from there, and nobody has to chase anybody.</p>
      </section>
    </div>
    <div class="column">
      <section class="sheet">
        <header class="sheet-head"><h2>Set up the split</h2></header>
        <div class="form-stack">
          <label>Shared costs each month<input id="split-shared" data-shared inputmode="decimal" value="${sharedCosts()}"></label>
          <button type="button" class="text-button" data-action="use-needs">Use the planned needs, ${formatMoney(plannedNeeds())}</button>
          ${earners}
          <fieldset class="choice">
            <legend class="label">Split the costs</legend>
            ${choice('income', 'In proportion to income')}
            ${choice('equal', 'In equal parts')}
            ${two ? choice('custom', 'By a share you set') : ''}
          </fieldset>
          ${two && method === 'custom' ? `<label>${escapeHtml(household.income[0].source)} pays <output id="custom-output">${customShare}%</output><input id="custom-share" type="range" min="0" max="100" step="1" value="${customShare}" data-custom></label>` : ''}
        </div>
      </section>
    </div>
  </div>`;
}

export function handle(event) {
  const target = event.target;
  if (event.type === 'input' && 'custom' in target.dataset) {
    changeQuietly((book) => (book.split.customShare = Number(target.value)));
    document.getElementById('custom-output').textContent = `${target.value}%`;
    document.getElementById('split-result').innerHTML = resultTable();
    return false;
  }
  if (event.type === 'change') {
    if (target.name === 'method') change((book) => (book.split.method = target.value));
    if ('shared' in target.dataset) change((book) => (book.split.shared = Math.max(0, parseAmount(target.value))));
    if (target.dataset.income) change((book) => (book.income.find((earner) => earner.id === target.dataset.income).amount = Math.max(0, parseAmount(target.value))));
    return false;
  }
  if (event.type === 'click' && target.closest('[data-action="use-needs"]')) change((book) => delete book.split.shared);
  return false;
}
