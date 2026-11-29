// Savings goals: what is saved against each target, when it will be reached at its monthly amount, a way to add
// money or change the pace, and a check of how many months of needs the emergency fund would cover.

import { planBar } from '../charts.js';
import { addMonths, monthLabel, monthOf, todayIso } from '../dates.js';
import { escapeHtml, formatMoney, formatWhole, parseAmount, percent, sum } from '../money.js';
import { change, household, monthsToGoal, newId } from '../store.js';

let formError = '';
let cushionMonths = 6;

function finishLine(goal) {
  const months = monthsToGoal(goal);
  if (months === 0) return 'Reached. Move the monthly amount to the next goal.';
  if (months === null) return 'Set a monthly amount to see when this is reached.';
  return `${formatMoney(goal.target - goal.saved)} to go: reached in ${monthLabel(addMonths(monthOf(todayIso()), months))}, ${months} ${months === 1 ? 'month' : 'months'} from now.`;
}

function goalCard(goal) {
  return `
  <li class="goal-card">
    <div class="goal-card-head"><h3>${escapeHtml(goal.name)}</h3><b>${formatMoney(goal.saved)} <span class="quiet">of ${formatMoney(goal.target)}, ${percent(goal.saved, goal.target)}%</span></b></div>
    ${planBar(goal.saved, goal.target, 0)}
    <p class="sheet-note">${finishLine(goal)}</p>
    <div class="form-row form-row-four">
      <label>Monthly amount<input id="goal-monthly-${goal.id}" data-goal-monthly="${goal.id}" inputmode="decimal" value="${goal.monthly}"></label>
      <label>Target<input id="goal-target-${goal.id}" data-goal-target="${goal.id}" inputmode="decimal" value="${goal.target}"></label>
      <label>Add money now<input id="goal-add-${goal.id}" data-goal-add="${goal.id}" inputmode="decimal" placeholder="50"></label>
      <button type="button" class="button button-quiet" data-add-to="${goal.id}" aria-label="Add this money to ${escapeHtml(goal.name)}">Add money</button>
    </div>
    <button type="button" class="text-button is-danger" data-remove-goal="${goal.id}">Remove this goal</button>
  </li>`;
}

function goalsSheet() {
  const saved = sum(household.goals, (goal) => goal.saved);
  const monthly = sum(household.goals, (goal) => goal.monthly);
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>What you are saving for</h2><p class="quiet">${formatWhole(saved)} saved, ${formatWhole(monthly)} going in each month</p></header>
    ${household.goals.length ? `<ul class="goal-cards">${household.goals.map(goalCard).join('')}</ul>` : '<p class="sheet-note">No goals yet. Name the first one below: an emergency fund is the usual place to start.</p>'}
  </section>`;
}

function newGoalForm() {
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>Start a goal</h2></header>
    <form id="add-goal" class="form-row" novalidate>
      <label class="field-wide">Saving for<input id="goal-name" name="name" placeholder="School trip" autocomplete="off"></label>
      <label>Target<input name="target" inputmode="decimal" placeholder="600"></label>
      <label>Saved so far<input name="saved" inputmode="decimal" placeholder="0"></label>
      <label>Each month<input name="monthly" inputmode="decimal" placeholder="50"></label>
      <button class="button">Start goal</button>
    </form>
    ${formError ? `<p class="form-error" role="alert">${formError}</p>` : ''}
  </section>`;
}

function cushionSheet() {
  const needs = sum(household.categories.filter((category) => category.group === 'needs'), (category) => category.planned);
  const fund = household.goals.find((goal) => /emergency/i.test(goal.name));
  const target = needs * cushionMonths;
  const covered = fund && needs > 0 ? fund.saved / needs : 0;
  const options = [3, 4, 6, 9].map((months) => `<option value="${months}"${months === cushionMonths ? ' selected' : ''}>${months} months of needs</option>`).join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>How long the emergency fund lasts</h2></header>
    <p class="big-figure"><mark>${covered.toFixed(1)} months</mark></p>
    <p class="sheet-note">Your needs are planned at ${formatMoney(needs)} a month. ${fund ? `The ${formatMoney(fund.saved)} saved would cover them for ${covered.toFixed(1)} months with no pay coming in.` : 'Start a goal with "emergency" in its name and this shows how long it would last.'}</p>
    <div class="form-row">
      <label>Cushion to aim for<select id="cushion-months" data-cushion>${options}</select></label>
      ${fund ? `<button type="button" class="button button-quiet" data-action="set-cushion">Set the target to ${formatWhole(target)}</button>` : ''}
    </div>
    <p class="sheet-note">Three months suits two steady incomes. Six suits one income, self-employment or a home you own. <a href="#/guides/emergency-fund">Read the emergency fund guide</a></p>
  </section>`;
}

export function render() {
  return `
  <div class="columns">
    <div class="column">${goalsSheet()}</div>
    <div class="column">${cushionSheet()}${newGoalForm()}</div>
  </div>`;
}

const goalIn = (book, id) => book.goals.find((goal) => goal.id === id);

export function handle(event) {
  const target = event.target;
  if (event.type === 'change') {
    const { goalMonthly, goalTarget } = target.dataset;
    if (goalMonthly) change((book) => (goalIn(book, goalMonthly).monthly = Math.max(0, parseAmount(target.value))));
    if (goalTarget) change((book) => (goalIn(book, goalTarget).target = Math.max(0, parseAmount(target.value))));
    if ('cushion' in target.dataset) {
      cushionMonths = Number(target.value);
      return true;
    }
    return false;
  }
  if (event.type === 'click') {
    const button = target.closest('button');
    if (!button) return false;
    const { addTo, removeGoal, action } = button.dataset;
    if (addTo) {
      const amount = parseAmount(document.getElementById(`goal-add-${addTo}`).value);
      if (amount > 0) change((book) => (goalIn(book, addTo).saved = parseAmount(goalIn(book, addTo).saved + amount)));
    }
    if (removeGoal) change((book) => (book.goals = book.goals.filter((goal) => goal.id !== removeGoal)));
    if (action === 'set-cushion') {
      const needs = sum(household.categories.filter((category) => category.group === 'needs'), (category) => category.planned);
      change((book) => (book.goals.find((goal) => /emergency/i.test(goal.name)).target = needs * cushionMonths));
    }
    return false;
  }
  if (event.type === 'submit' && target.id === 'add-goal') {
    event.preventDefault();
    const form = new FormData(target);
    const name = String(form.get('name')).trim();
    const goalTarget = parseAmount(form.get('target'));
    if (!name || goalTarget <= 0) {
      formError = !name ? 'Say what the goal is for, such as School trip.' : 'Enter the target as a number above zero.';
      return true;
    }
    formError = '';
    change((book) => book.goals.push({ id: newId('goal'), name, target: goalTarget, saved: Math.max(0, parseAmount(form.get('saved'))), monthly: Math.max(0, parseAmount(form.get('monthly'))) }));
  }
  return false;
}
