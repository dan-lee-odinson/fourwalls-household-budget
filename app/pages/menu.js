// All pages, and the household's data: rename the book, download a backup, restore one, start an empty book or bring
// back the worked example. The book lives in this browser only.

import { todayIso } from '../dates.js';
import { escapeHtml } from '../money.js';
import { change, household, replaceHousehold } from '../store.js';

const pages = [
  ['#/', 'overview', 'Overview', 'The month as one sum, spending against the plan, bills coming up.'],
  ['#/budget', 'budget', 'Budget planner', 'Plan every category, edit amounts in place, give every dollar a job.'],
  ['#/spending', 'spending', 'Spending', 'Log transactions, search the month, see where the money went.'],
  ['#/import', 'import', 'Import a statement', 'Read a bank or card statement from a CSV, Excel or PDF file.'],
  ['#/bills', 'bills', 'Bills calendar', 'Every monthly bill on its due day, ticked off as it is paid.'],
  ['#/goals', 'goals', 'Savings goals', 'Targets, monthly amounts and the month each goal is reached.'],
  ['#/debts', 'debts', 'Debt payoff', 'A debt-free date, snowball or avalanche, and what extra payments save.'],
  ['#/split', 'split', 'Fair split', 'Divide shared costs between two earners in proportion to pay.'],
  ['#/guides', 'guides', 'Guides', 'Six short reads on budgeting, emergency funds and debt.'],
];

let notice = '';

export function render() {
  const links = pages
    .map(([href, icon, title, about]) => `<li><a class="page-link" href="${href}"><svg aria-hidden="true"><use href="#icon-${icon}"/></svg><span><b>${title}</b><small>${about}</small></span></a></li>`)
    .join('');
  return `
  <div class="columns columns-even">
    <div class="column"><section class="sheet"><header class="sheet-head"><h2>Every page</h2></header><ul class="page-links">${links}</ul></section></div>
    <div class="column">
      <section class="sheet">
        <header class="sheet-head"><h2>Your household's book</h2></header>
        <div class="form-stack">
          <label>Name of the household<input id="household-name" data-household-name value="${escapeHtml(household.name)}"></label>
          <p class="sheet-note">The book holds ${household.transactions.length} transactions, ${household.bills.length} bills, ${household.goals.length} goals and ${household.debts.length} debts. It is kept in this browser and sent nowhere.</p>
          <button type="button" class="button" data-action="download">Download a backup</button>
          <label>Restore from a backup file<input id="restore-file" type="file" accept="application/json,.json" data-restore></label>
          <button type="button" class="button button-quiet" data-action="start-empty">Start your own empty book</button>
          <button type="button" class="button button-quiet" data-action="load-example">Bring back the Alder Street example</button>
          ${notice ? `<p class="sheet-note" role="status"><mark>${notice}</mark></p>` : ''}
        </div>
      </section>
    </div>
  </div>`;
}

function downloadBackup() {
  const file = new Blob([JSON.stringify(household, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `fourwalls-backup-${todayIso()}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function restoreBackup(file) {
  try {
    const book = JSON.parse(await file.text());
    if (book.version !== 1 || !Array.isArray(book.transactions) || !Array.isArray(book.categories)) throw new Error('not a backup');
    notice = `Restored ${escapeHtml(book.name ?? 'the household')} from ${escapeHtml(file.name)}.`;
    replaceHousehold(book);
  } catch {
    notice = `${escapeHtml(file.name)} is not a Fourwalls backup. Choose a file saved with Download a backup.`;
    replaceHousehold(household);
  }
}

export function handle(event) {
  const target = event.target;
  if (event.type === 'change') {
    if ('householdName' in target.dataset) change((book) => (book.name = target.value.trim() || 'Our household'));
    if ('restore' in target.dataset && target.files[0]) restoreBackup(target.files[0]);
    return false;
  }
  if (event.type !== 'click') return false;
  const action = target.closest('[data-action]')?.dataset.action;
  if (action === 'download') {
    downloadBackup();
    notice = 'Backup downloaded. Keep it somewhere you can find it.';
    return true;
  }
  if (action === 'start-empty' || action === 'load-example') {
    import('../seed.js').then((seed) => {
      notice = action === 'start-empty' ? 'A fresh book is open. Start with your pay in the budget planner.' : 'The Alder Street example is back.';
      replaceHousehold(action === 'start-empty' ? seed.emptyHousehold() : seed.demoHousehold(todayIso()));
    });
  }
  return false;
}
