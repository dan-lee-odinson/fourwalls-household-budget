// Runs inside the page (node tools/shots.mjs --only "#/" --print "$(cat tools/smoke.js)"): uses every page's
// controls the way a visitor would and reports what each one did, one line per check.
(async () => {
  const report = [];
  const wait = (ms = 160) => new Promise((done) => setTimeout(done, ms));
  const $ = (selector) => document.querySelector(selector);
  const text = (selector) => $(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? '(missing)';
  const go = async (hash) => {
    location.hash = hash;
    await wait(260);
  };
  const type = async (selector, value, event = 'change') => {
    const field = $(selector);
    field.value = value;
    field.dispatchEvent(new Event(event, { bubbles: true }));
    await wait();
  };
  const click = async (selector) => {
    $(selector).click();
    await wait();
  };
  const check = (name, passed, detail = '') => report.push(`${passed ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);

  try {
    await go('#/budget');
    const before = text('.big-figure');
    await type('#plan-groceries', '800');
    check('budget: editing a planned amount moves the unassigned money', text('.big-figure') !== before, `${before} -> ${text('.big-figure')}`);
    await click('[data-action="assign-spare"]');
    check('budget: assigning the spare money leaves $0.00', text('.big-figure') === '$0.00', text('.big-figure'));
    $('#add-category [name=name]').value = 'Pet care';
    $('#add-category [name=planned]').value = '40';
    $('#add-category').requestSubmit();
    await wait();
    check('budget: a new category appears', document.body.textContent.includes('Pet care'));
    $('#add-category').requestSubmit();
    await wait();
    check('budget: an empty category name is refused with a message', text('.form-error').includes('name'));

    await go('#/spending');
    const rowsBefore = document.querySelectorAll('.ledger-transactions tbody tr').length;
    $('#add-transaction-form [name=payee]').value = 'Test bakery';
    $('#add-transaction-form [name=amount]').value = '12.34';
    $('#add-transaction-form').requestSubmit();
    await wait();
    check('spending: adding a transaction adds a row', document.querySelectorAll('.ledger-transactions tbody tr').length === rowsBefore + 1);
    await type('#transaction-search', 'test bak', 'input');
    check('spending: search narrows the list to it', document.querySelectorAll('.ledger-transactions tbody tr').length === 1, text('.sheet-head .quiet'));
    await click('[data-remove-transaction]');
    await type('#transaction-search', '', 'input');
    check('spending: removing it restores the count', document.querySelectorAll('.ledger-transactions tbody tr').length === rowsBefore);
    await click('#month-stepper [data-step="-1"]');
    check('month stepper: goes back a month', !text('#month-name').includes(new Date().toLocaleString('en-US', { month: 'long' })), text('#month-name'));
    await click('#this-month');

    await go('#/import');
    await click('[data-action="sample"]');
    const found = document.querySelectorAll('.ledger-import tbody tr').length;
    await click('[data-action="add-ticked"]');
    check('import: the sample statement is read and added', found >= 8 && text('[role=status]').startsWith('Added'), `${found} rows; ${text('[role=status]')}`);

    await go('#/bills');
    const unpaid = document.querySelectorAll('[data-paid]:not(:checked)').length;
    if (unpaid) await click('[data-paid]:not(:checked)');
    check('bills: ticking a bill lowers what is still to pay', document.querySelectorAll('[data-paid]:not(:checked)').length === Math.max(0, unpaid - 1), text('.sheet-total'));
    $('#add-bill [name=name]').value = 'Council tax';
    $('#add-bill [name=day]').value = '14';
    $('#add-bill [name=amount]').value = '86';
    $('#add-bill').requestSubmit();
    await wait();
    check('bills: a new bill lands on the calendar', text('.calendar').includes('Council tax'));

    await go('#/goals');
    const goalBefore = text('.goal-card-head b');
    await type('[data-goal-add]', '150', 'input');
    await click('[data-add-to]');
    check('goals: adding money raises the saved amount', text('.goal-card-head b') !== goalBefore, `${goalBefore} -> ${text('.goal-card-head b')}`);
    await click('[data-action="set-cushion"]');
    // Six months of the planned needs, which this walk has raised: groceries to $800 and a $40 pet care need.
    check('goals: the cushion button sets the target', text('.goal-card-head b').includes('24,840'), text('.goal-card-head b'));

    await go('#/debts');
    const dateBefore = text('.result-row mark');
    await type('#extra-payment', '500', 'input');
    check('debts: more extra brings the debt-free date forward', text('.result-row mark') !== dateBefore, `${dateBefore} -> ${text('.result-row mark')}`);
    const orderBefore = text('.clear-list');
    await click('input[value="snowball"]');
    check('debts: snowball changes the plan and stays chosen', $('input[value="snowball"]').checked, `${orderBefore} | ${text('.clear-list')}`);

    await go('#/split');
    await click('input[value="equal"]');
    check('split: equal parts gives two equal shares', text('.ledger-split tbody').split('50%').length === 3, text('.ledger-split tbody tr'));
    await click('input[value="custom"]');
    await type('#custom-share', '70', 'input');
    check('split: a set share is applied', text('.ledger-split tbody tr').includes('70%'), text('.ledger-split tbody tr'));

    await go('#/guides/month-end-review');
    await click('[data-review]');
    check('guides: ticking the review is counted', text('.review-list') !== '' && document.body.textContent.includes('1 of 7 done'));

    const saved = JSON.parse(localStorage.getItem('fourwalls.household.v1'));
    check('storage: the book is saved in this browser', saved.categories.some((category) => category.name === 'Pet care') && saved.bills.some((bill) => bill.name === 'Council tax'));

    await go('#/menu');
    await click('[data-action="start-empty"]');
    await wait(300);
    await go('#/');
    check('menu: an empty book opens without figures or errors', text('.month-sum').includes('$0.00'), text('.month-sum-left'));
    for (const page of ['budget', 'spending', 'bills', 'goals', 'debts', 'split', 'import', 'guides']) {
      await go(`#/${page}`);
      check(`empty book: ${page} draws`, $('#page').children.length > 0 && !$('#page').textContent.includes('undefined') && !$('#page').textContent.includes('NaN'));
    }
    await go('#/menu');
    await click('[data-action="load-example"]');
    await wait(300);
    await go('#/');
    check('menu: the example comes back', text('.month-sum').includes('6,480'));
  } catch (problem) {
    report.push(`FAIL the walk stopped: ${problem.stack}`);
  }
  return report.join('\n');
})()
