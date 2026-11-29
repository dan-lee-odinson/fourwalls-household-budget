// Guides: the list of short reads, one guide at a time on its own link, the month-end review as a tick list that is
// saved for each month, and a glossary of the words budgets use.

import { monthLabel, monthOf, todayIso } from '../dates.js';
import { glossary, guides } from '../guides-content.js';
import { change, household } from '../store.js';

function guideList() {
  const cards = guides
    .map((guide) => `
      <li><a class="guide-link" href="#/guides/${guide.slug}"><h2>${guide.title}</h2><p>${guide.summary}</p><small>${guide.minutes} minute read</small></a></li>`)
    .join('');
  const terms = glossary.map(([term, meaning]) => `<div><dt>${term}</dt><dd>${meaning}</dd></div>`).join('');
  return `
  <div class="columns">
    <div class="column"><ul class="guide-list">${cards}</ul></div>
    <div class="column">
      <section class="sheet"><header class="sheet-head"><h2>Words budgets use</h2></header><dl class="glossary">${terms}</dl></section>
    </div>
  </div>`;
}

function reviewChecklist(guide) {
  const month = monthOf(todayIso());
  const ticked = household.reviews?.[month] ?? {};
  const done = guide.checklist.filter(([id]) => ticked[id]).length;
  const items = guide.checklist
    .map(([id, text]) => `<li><label class="check-row"><input type="checkbox" data-review="${id}"${ticked[id] ? ' checked' : ''}>${text}</label></li>`)
    .join('');
  return `
  <section class="sheet">
    <header class="sheet-head"><h2>${monthLabel(month)} review</h2><p class="quiet">${done} of ${guide.checklist.length} done</p></header>
    <ul class="review-list">${items}</ul>
    ${done === guide.checklist.length ? `<p class="sheet-note"><mark>${monthLabel(month)} is reviewed.</mark> The list starts fresh next month.</p>` : ''}
  </section>`;
}

function guidePage(guide) {
  const others = guides.filter((other) => other.slug !== guide.slug).map((other) => `<li><a href="#/guides/${other.slug}">${other.title}</a></li>`).join('');
  return `
  <div class="columns">
    <div class="column">
      <article class="sheet prose">
        <p><a href="#/guides">All guides</a> <span class="quiet">/ ${guide.minutes} minute read</span></p>
        <h2 class="prose-title">${guide.title}</h2>
        ${guide.body}
      </article>
      ${guide.checklist ? reviewChecklist(guide) : ''}
    </div>
    <div class="column">
      <section class="sheet"><header class="sheet-head"><h2>More guides</h2></header><ul class="link-list">${others}</ul></section>
    </div>
  </div>`;
}

export function render(route) {
  const guide = guides.find((item) => item.slug === route.rest);
  return guide ? guidePage(guide) : guideList();
}

export function handle(event) {
  const id = event.target.dataset?.review;
  if (event.type === 'change' && id) {
    const month = monthOf(todayIso());
    change((book) => {
      book.reviews = book.reviews ?? {};
      book.reviews[month] = { ...book.reviews[month], [id]: event.target.checked };
    });
  }
  return false;
}
