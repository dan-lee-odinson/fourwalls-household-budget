// The shell: loads the household, draws the page its link names, keeps the page title, the month stepper and the
// current-page marks in step, and redraws whenever the book or the month changes.

import { monthLabel, monthOf, shiftMonth, todayIso } from './dates.js';
import { drawRoute, forwardEvents } from './router.js';
import { loadHousehold, onChange, showMonth, view } from './store.js';

const outlet = document.getElementById('page');
const pageTitle = document.getElementById('page-title');
const monthStepper = document.getElementById('month-stepper');
const monthName = document.getElementById('month-name');
const thisMonthButton = document.getElementById('this-month');

function markCurrentPage(route) {
  pageTitle.textContent = route.title;
  document.title = `${route.title} · Fourwalls household budget`;
  monthStepper.hidden = !route.monthly;
  monthName.textContent = monthLabel(view.month);
  thisMonthButton.hidden = view.month === monthOf(todayIso());
  for (const link of document.querySelectorAll('[data-route]')) {
    const names = link.dataset.route.split(' ');
    if (names.includes(route.name || 'overview')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

const redraw = () => drawRoute(outlet, markCurrentPage);

monthStepper.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  showMonth(button === thisMonthButton ? monthOf(todayIso()) : shiftMonth(view.month, Number(button.dataset.step)));
});

document.getElementById('skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  outlet.focus();
});

window.addEventListener('hashchange', redraw);
onChange(redraw);
forwardEvents(outlet, redraw);

await loadHousehold();
redraw();
