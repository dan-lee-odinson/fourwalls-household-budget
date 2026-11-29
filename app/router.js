// Hash routes. Each page is its own module, fetched the first time its link is followed, so opening the site loads
// only the shell. A page module exports render() (its HTML) and may export handle(event, route, redraw) for clicks,
// edits and forms; handle returns true when the page should be drawn again, or calls redraw itself after slow work.

export const routes = {
  '': { title: 'Overview', monthly: true, load: () => import('./pages/overview.js') },
  budget: { title: 'Budget planner', monthly: true, load: () => import('./pages/budget.js') },
  spending: { title: 'Spending', monthly: true, load: () => import('./pages/spending.js') },
  import: { title: 'Import a statement', load: () => import('./pages/import.js') },
  bills: { title: 'Bills calendar', monthly: true, load: () => import('./pages/bills.js') },
  goals: { title: 'Savings goals', load: () => import('./pages/goals.js') },
  debts: { title: 'Debt payoff', load: () => import('./pages/debts.js') },
  split: { title: 'Fair split', load: () => import('./pages/split.js') },
  guides: { title: 'Guides', load: () => import('./pages/guides.js') },
  menu: { title: 'All pages', load: () => import('./pages/menu.js') },
};

/** "#/guides/sinking-funds" as { name: "guides", rest: "sinking-funds" }; anything unknown is the overview. */
export function currentRoute() {
  const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  return routes[name] ? { name, rest: rest.join('/'), ...routes[name] } : { name: '', rest: '', ...routes[''] };
}

let shown = { page: null, route: null };

/** Draw the current route into `outlet`, keeping the caret where it was when the same page is drawn again. */
export async function drawRoute(outlet, afterDraw) {
  const route = currentRoute();
  window.__shotReady = false;
  const page = await route.load();
  const samePage = shown.route?.name === route.name && shown.route?.rest === route.rest;
  const focused = samePage ? document.activeElement : null;
  const caret = focused && 'selectionStart' in focused ? safeCaret(focused) : null;
  outlet.innerHTML = page.render(route);
  shown = { page, route };
  if (focused?.id) {
    const again = document.getElementById(focused.id);
    if (again && again !== document.activeElement) {
      again.focus({ preventScroll: true });
      if (caret !== null) restoreCaret(again, caret);
    }
  } else if (!samePage) {
    window.scrollTo(0, 0);
  }
  afterDraw(route);
  page.afterRender?.(route);
  window.__shotReady = true;
}

function safeCaret(field) {
  try {
    return field.selectionStart;
  } catch {
    return null;
  }
}

function restoreCaret(field, caret) {
  try {
    field.setSelectionRange(caret, caret);
  } catch {
    // Number and date fields have no caret to restore.
  }
}

/** Send clicks, edits and form submits inside `outlet` to the page on screen, and redraw when it asks. */
export function forwardEvents(outlet, redraw) {
  for (const type of ['click', 'change', 'input', 'submit']) {
    outlet.addEventListener(type, (event) => {
      if (shown.page?.handle?.(event, shown.route, redraw) === true) redraw();
    });
  }
}
