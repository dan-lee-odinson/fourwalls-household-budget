// Import a statement: choose a CSV, Excel, PDF or photo of a bank or card statement, check the transactions that were
// read (each with a guessed category, likely repeats unticked), and add the ticked ones to the book. Files are read in
// the browser and go nowhere.

import { dayLabel, isoDate, parseIso, todayIso } from '../dates.js';
import { escapeHtml, formatMoney, sum } from '../money.js';
import { alreadyInBook, findTransactions, guessCategory, readStatementRows, statementKind } from '../statement.js';
import { change, household, newId } from '../store.js';

// What is on screen: the statement being checked, a message, and OCR progress while a photo is read.
const draft = { fileName: '', rows: null, entries: [], moneyIn: 0, unread: 0, outIs: 'auto', busy: '', error: '', notice: '' };

/** A short card statement dated over the last week, so the import can be tried without a file of your own. */
function sampleStatement() {
  const daysAgo = (count) => {
    const date = parseIso(todayIso());
    date.setDate(date.getDate() - count);
    return isoDate(date);
  };
  const usDate = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
  const known = household.transactions.find((entry) => entry.date >= daysAgo(9) && entry.date <= todayIso());
  const lines = [
    ['Transaction Date', 'Description', 'Amount'],
    [usDate(daysAgo(1)), 'HARBOUR ROAD FUEL 0423', '-47.02'],
    [usDate(daysAgo(1)), 'RIVERSIDE PHARMACY', '-12.85'],
    [usDate(daysAgo(2)), 'CITY TRANSIT TOP-UP', '-20.00'],
    [usDate(daysAgo(3)), 'PAYROLL DEPOSIT ANA M', '3650.00'],
    [usDate(daysAgo(3)), 'NOODLE BAR', '-31.40'],
    [usDate(daysAgo(4)), 'BOOKSHOP ON THE GREEN', '-18.99'],
    [usDate(daysAgo(5)), 'GREENLEAF MARKET #114', '-64.18'],
    [usDate(daysAgo(6)), 'NORTHSIDE HARDWARE', '-27.50'],
  ];
  if (known) lines.push([usDate(known.date), known.payee.toUpperCase(), `-${known.amount.toFixed(2)}`]);
  return lines;
}

function useRows(rows, fileName) {
  const found = findTransactions(rows, draft.outIs);
  const out = found.entries.filter((entry) => entry.direction === 'out');
  draft.fileName = fileName;
  draft.rows = rows;
  draft.moneyIn = found.entries.length - out.length;
  draft.unread = found.unread;
  draft.shownAs = found.outIs;
  draft.entries = out.map((entry) => {
    const repeat = alreadyInBook(entry, household);
    return { ...entry, id: newId('import'), category: guessCategory(entry.payee, household), repeat, include: !repeat };
  });
  draft.error = out.length === 0 ? `No money-out transactions could be read from ${fileName}. A statement needs a date, a description and an amount on each line.` : '';
}

async function readFile(file, redraw) {
  Object.assign(draft, { rows: null, entries: [], error: '', notice: '', outIs: 'auto', busy: statementKind(file) === 'image' ? 'Reading the text in the picture: 0%' : `Reading ${file.name}` });
  redraw();
  try {
    const rows = await readStatementRows(file, (done) => {
      const status = document.getElementById('import-progress');
      draft.busy = `Reading the text in the picture: ${Math.round(done * 100)}%`;
      if (status) status.textContent = draft.busy;
    });
    useRows(rows, file.name);
  } catch (problem) {
    draft.error = problem.message || `${file.name} could not be read.`;
  }
  draft.busy = '';
  redraw();
}

function chooser() {
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Choose a statement</h2></header>
    <div class="form-row import-actions">
      <label>Bank or card statement file<input id="statement-file" type="file" accept=".csv,.tsv,.txt,.xlsx,.pdf,.png,.jpg,.jpeg,.webp,text/csv,application/pdf,image/*" data-statement></label>
      <button type="button" class="button button-quiet" data-action="sample">Try a sample statement</button>
    </div>
    ${draft.busy ? `<p id="import-progress" class="sheet-note" role="status"><mark>${escapeHtml(draft.busy)}</mark></p>` : ''}
    ${draft.error ? `<p class="form-error" role="alert">${escapeHtml(draft.error)}</p>` : ''}
    ${draft.notice ? `<p class="sheet-note" role="status"><mark>${draft.notice}</mark> <a href="#/spending">See them in Spending</a></p>` : ''}
    <p class="sheet-note">The file is opened by this page and read on your device. Nothing is uploaded.</p>
  </section>`;
}

function preview() {
  if (!draft.rows || draft.entries.length === 0) return '';
  const options = (chosen) => household.categories.map((category) => `<option value="${category.id}"${category.id === chosen ? ' selected' : ''}>${escapeHtml(category.name)}</option>`).join('');
  const ticked = draft.entries.filter((entry) => entry.include);
  const rows = draft.entries
    .map((entry) => `
      <tr class="${entry.include ? '' : 'is-skipped'}">
        <td class="cell-check"><input type="checkbox" id="include-${entry.id}" data-include="${entry.id}"${entry.include ? ' checked' : ''} aria-label="Add ${escapeHtml(entry.payee)}, ${formatMoney(entry.amount)}"></td>
        <td class="cell-date">${dayLabel(entry.date)}</td>
        <th scope="row">${escapeHtml(entry.payee)}${entry.repeat ? '<small class="is-over">Same date and amount already in the book</small>' : ''}</th>
        <td class="cell-field"><select id="category-${entry.id}" data-category="${entry.id}" aria-label="Category for ${escapeHtml(entry.payee)}">${options(entry.category)}</select></td>
        <td class="cell-money">${formatMoney(entry.amount)}</td>
      </tr>`)
    .join('');
  const left = [draft.moneyIn ? `${draft.moneyIn} of money coming in left out` : '', draft.unread ? `${draft.unread} lines without a date and amount skipped` : ''].filter(Boolean).join(', ');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Check what was read from ${escapeHtml(draft.fileName)}</h2><p class="quiet">${draft.entries.length} payments found${left ? `, ${left}` : ''}</p></header>
    <table class="ledger ledger-stack ledger-import">
      <thead><tr><th scope="col">Add</th><th scope="col">Date</th><th scope="col">Paid to</th><th scope="col">Category</th><th scope="col" class="cell-money">Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="form-row import-actions">
      <label>In this file, money out is written<select id="out-is" data-out-is><option value="negative"${draft.shownAs === 'negative' ? ' selected' : ''}>as a minus amount (most bank exports)</option><option value="positive"${draft.shownAs === 'positive' ? ' selected' : ''}>as a plain amount (most card statements)</option></select></label>
      <button type="button" class="button" data-action="add-ticked"${ticked.length ? '' : ' disabled'}>Add ${ticked.length} ${ticked.length === 1 ? 'transaction' : 'transactions'}, ${formatMoney(sum(ticked, (entry) => entry.amount))}</button>
    </div>
  </section>`;
}

function formats() {
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Files this page reads</h2></header>
    <dl class="glossary">
      <div><dt>CSV</dt><dd>The export every bank and card offers, and the most reliable. Columns are found by their headings: date, description, amount, or separate paid-out and paid-in columns.</dd></div>
      <div><dt>Excel .xlsx</dt><dd>The first sheet of the workbook, read the same way. Date cells are understood.</dd></div>
      <div><dt>PDF</dt><dd>Statements saved from online banking, where the text can be selected. Each line that starts with a date and ends with an amount becomes a transaction.</dd></div>
      <div><dt>Photos and scans</dt><dd>A PNG or JPEG of a paper statement, or a scanned PDF. The text is recognised on your device, which takes a few seconds a page. Check the amounts: a blurred photo can turn an 8 into a 3.</dd></div>
    </dl>
  </section>
  <section class="sheet">
    <header class="sheet-head"><h2>How categories are guessed</h2></header>
    <p class="sheet-note">A payee you have logged before goes where you filed it last time. A new one is matched on words in its name: a market is groceries, a pharmacy is health. Anything else lands in ${escapeHtml(household.categories.find((category) => category.id === 'other')?.name ?? 'a catch-all category')} until you change it in the list.</p>
  </section>`;
}

export function render() {
  return `
  <div class="columns">
    <div class="column">${chooser()}${preview()}</div>
    <div class="column">${formats()}</div>
  </div>`;
}

export function handle(event, route, redraw) {
  const target = event.target;
  if (event.type === 'change') {
    const { include, category } = target.dataset;
    if ('statement' in target.dataset && target.files[0]) readFile(target.files[0], redraw);
    if (include) draft.entries.find((entry) => entry.id === include).include = target.checked;
    if (category) draft.entries.find((entry) => entry.id === category).category = target.value;
    if ('outIs' in target.dataset && draft.rows) {
      draft.outIs = target.value;
      useRows(draft.rows, draft.fileName);
    }
    return !('statement' in target.dataset);
  }
  if (event.type !== 'click') return false;
  const action = target.closest('[data-action]')?.dataset.action;
  if (action === 'sample') {
    Object.assign(draft, { outIs: 'auto', notice: '', error: '' });
    useRows(sampleStatement(), 'sample-card-statement.csv');
    return true;
  }
  if (action === 'add-ticked') {
    const ticked = draft.entries.filter((entry) => entry.include);
    const total = sum(ticked, (entry) => entry.amount);
    Object.assign(draft, { rows: null, entries: [], notice: `Added ${ticked.length} ${ticked.length === 1 ? 'transaction' : 'transactions'}, ${formatMoney(total)}, from ${escapeHtml(draft.fileName)}.` });
    change((book) => {
      for (const entry of ticked) book.transactions.push({ id: newId('transaction'), date: entry.date, payee: entry.payee, category: entry.category, amount: entry.amount });
    });
  }
  return false;
}
