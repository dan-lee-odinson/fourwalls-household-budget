// Overview: the month as one sum (in, spent, saved, left), spending against the plan, the categories closest to their
// limit, the bills coming up and the savings goals.

import { lineChart, planBar } from '../charts.js';
import { addMonths, dayLabel, dayOf, daysInMonth, dueInWords, monthLabel, monthOf, monthShort, todayIso } from '../dates.js';
import { escapeHtml, formatMoney, formatWhole, percent, sum } from '../money.js';
import { billsDueSoon, household, monthProgress, monthSummary, monthsToGoal, transactionsIn, view } from '../store.js';

/** Running total of everything paid out, day by day, up to `lastDay`. */
function cumulativeSpending(month, lastDay) {
  const perDay = new Array(lastDay + 1).fill(0);
  for (const entry of transactionsIn(month)) {
    if (dayOf(entry.date) <= lastDay) perDay[dayOf(entry.date)] += entry.amount;
  }
  let running = 0;
  return perDay.map((amount) => (running += amount));
}

function monthSum(summary, month) {
  const today = todayIso();
  const isCurrent = month === monthOf(today);
  const daysLeft = daysInMonth(month) - dayOf(today) + 1;
  let leftNote = month < monthOf(today) ? 'carried into the next month' : 'nothing logged yet';
  if (isCurrent) leftNote = summary.left >= 0 ? `${formatMoney(summary.left / daysLeft)} a day for the ${daysLeft} days left` : 'over what came in: move money or trim a category';
  return `
  <section class="month-sum" aria-label="${monthLabel(month)} as one sum">
    <div class="month-sum-part"><span>Money in</span><b>${formatMoney(summary.income)}</b><small>${household.income.length} pay days a month</small></div>
    <i aria-hidden="true">&minus;</i>
    <div class="month-sum-part"><span>Spent</span><b>${formatMoney(summary.everyday)}</b><small>needs and wants so far</small></div>
    <i aria-hidden="true">&minus;</i>
    <div class="month-sum-part"><span>Saved and repaid</span><b>${formatMoney(summary.setAside)}</b><small>${percent(summary.setAside, summary.income)}% of money in</small></div>
    <i aria-hidden="true">=</i>
    <div class="month-sum-part month-sum-left"><span>Left this month</span><b><mark class="${summary.left < 0 ? 'mark-over' : ''}">${formatMoney(summary.left)}</mark></b><small>${leftNote}</small></div>
  </section>`;
}

function spendingChart(summary, month) {
  const today = todayIso();
  const days = daysInMonth(month);
  const lastDay = month === monthOf(today) ? dayOf(today) : month < monthOf(today) ? days : 0;
  const actual = cumulativeSpending(month, lastDay);
  const plan = new Array(days + 1).fill(summary.planned);
  const gap = summary.planned - summary.out;
  const chart = lineChart({
    series: [
      { values: plan, kind: 'plan' },
      { values: actual, kind: 'actual' },
    ],
    xLabels: [1, 8, 15, 22, days].map((day) => ({ index: day, text: `${day} ${monthShort(month)}` })),
    marker: lastDay > 0 ? { index: lastDay, seriesIndex: 1, text: `${formatWhole(summary.out)} paid out` } : null,
    label: `Money paid out day by day in ${monthLabel(month)}, against the plan of ${formatWhole(summary.planned)}`,
    height: 196,
  });
  const verdict = lastDay === 0
    ? `The plan for ${monthLabel(month)} is ${formatMoney(summary.planned)}. Nothing is logged yet.`
    : gap >= 0
      ? `${formatMoney(summary.out)} has gone out of the ${formatMoney(summary.planned)} planned, so ${formatMoney(gap)} of the plan is still unspent.`
      : `${formatMoney(summary.out)} has gone out against a plan of ${formatMoney(summary.planned)}: ${formatMoney(-gap)} over.`;
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Spending against the plan</h2>
      <p class="chart-key"><span class="key-actual">Paid out so far</span><span class="key-plan">The month's plan</span></p></header>
    ${chart}
    <p class="sheet-note">${verdict}</p>
  </section>`;
}

function tightCategories(summary, month) {
  const pace = monthProgress(month);
  const rows = summary.rows
    .filter((row) => row.group !== 'future' && row.planned > 0 && row.used !== 1)
    .sort((a, b) => b.used - a.used)
    .slice(0, 6)
    .map((row) => `
      <tr>
        <th scope="row"><i class="dot" style="background:${row.color}"></i>${escapeHtml(row.name)}</th>
        <td class="cell-bar">${planBar(row.actual, row.planned, pace)}</td>
        <td class="cell-money">${formatMoney(row.actual)} <span class="quiet">of ${formatWhole(row.planned)}</span></td>
        <td class="cell-money ${row.remaining < 0 ? 'is-over' : 'is-under'}">${row.remaining < 0 ? `${formatMoney(-row.remaining)} over` : `${formatMoney(row.remaining)} left`}</td>
      </tr>`)
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Where the plan is tightest</h2><a href="#/budget">Open the budget planner</a></header>
    ${rows ? `<table class="ledger ledger-stack"><tbody>${rows}</tbody></table>` : '<p class="sheet-note">No category has a plan yet. Give each one an amount in the budget planner.</p>'}
  </section>`;
}

function billsDue() {
  const due = billsDueSoon(14);
  const rows = due
    .map((bill) => `
      <li><span class="due-date">${dayLabel(bill.date)}</span>
        <span class="due-name">${escapeHtml(bill.name)}<small>${dueInWords(bill.date)}${bill.autopay ? ', paid automatically' : ''}</small></span>
        <b>${formatMoney(bill.amount)}</b></li>`)
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Bills due soon</h2><a href="#/bills">Open the bills calendar</a></header>
    ${rows ? `<ul class="due-list">${rows}</ul><p class="sheet-total"><span>${due.length} bills in the next 14 days</span><b>${formatMoney(sum(due, (bill) => bill.amount))}</b></p>` : '<p class="sheet-note">Nothing is due in the next two weeks.</p>'}
  </section>`;
}

function goalsProgress() {
  const thisMonth = monthOf(todayIso());
  const rows = household.goals
    .map((goal) => {
      const months = monthsToGoal(goal);
      const finish = months === null ? 'no monthly amount set' : months === 0 ? 'reached' : `done by ${monthLabel(addMonths(thisMonth, months))}`;
      return `
      <li><span class="goal-name">${escapeHtml(goal.name)}<small>${finish}</small></span>
        <span class="goal-figure">${formatWhole(goal.saved)} <span class="quiet">of ${formatWhole(goal.target)}</span></span>
        ${planBar(goal.saved, goal.target, 0)}</li>`;
    })
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Savings goals</h2><a href="#/goals">Open savings goals</a></header>
    ${rows ? `<ul class="goal-list">${rows}</ul>` : '<p class="sheet-note">No goals yet. Name the first thing you are saving for.</p>'}
  </section>`;
}

export function render() {
  const month = view.month;
  const summary = monthSummary(month);
  return `
  ${monthSum(summary, month)}
  <div class="columns">
    <div class="column">${spendingChart(summary, month)}${tightCategories(summary, month)}</div>
    <div class="column">${billsDue()}${goalsProgress()}</div>
  </div>
  ${household.isExample ? `<p class="page-foot">${escapeHtml(household.name)} is a worked example with six months of figures. <a href="#/menu">Start your own book</a> when you are ready, or <a href="#/import">import a bank statement</a>.</p>` : ''}`;
}
