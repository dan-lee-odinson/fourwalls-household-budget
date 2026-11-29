# fourwalls-household-budget

[![make.fun · best-household-budget-site-20261126-1457](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/dan-lee-odinson/fourwalls-household-budget/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/dan-lee-odinson/fourwalls-household-budget/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)

Fourwalls is a household budget book that runs in the browser from static files, with no build step, no account and no network request. Plan the month by category, log spending, import bank and card statements (CSV, Excel, PDF, or a photo read by OCR), keep a bills calendar, save toward goals, plan a debt payoff and split shared costs fairly between two earners. Everything is kept in the browser's own storage.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. To hand the site in the way the bounty's grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## What is where

| Path | Job |
| --- | --- |
| `app/index.html`, `app/style.css`, `app/main.js` | The shell: navigation, the month stepper, the page outlet, all styles |
| `app/router.js` | Hash routes; each page is fetched with `import()` the first time it is opened |
| `app/store.js` | The household's book: load, change, save, and the sums the pages read |
| `app/dates.js`, `app/money.js`, `app/charts.js`, `app/payoff.js` | Calendar helpers, money formatting, SVG charts, debt payoff arithmetic |
| `app/pages/` | One module per page: overview, budget, spending, import, bills, goals, debts, split, guides, menu |
| `app/statement.js`, `app/readers/` | Statement import: CSV, .xlsx and PDF readers written for this site, and the OCR reader |
| `app/vendor/tesseract/` | The Tesseract OCR engine and its English model (Apache-2.0), loaded only when a picture is imported |
| `app/seed.js`, `app/guides-content.js` | The worked-example household and the six guides |
| `tools/` | Screenshot script (`shots.mjs`), an in-browser walk of every control (`smoke.js`), import test files |

The first load is the shell alone, about 12 KB gzipped in 7 files. The OCR engine is about 7 MB and is never fetched unless someone imports a photo or a scanned PDF.

## Checks

```sh
node tools/shots.mjs                                   # retake the screenshots in shots.json
node tools/shots.mjs --only "#/" --print "$(cat tools/smoke.js)"   # use every control, report each result
node tools/fixtures/make-fixtures.mjs                  # build the PDF, picture and workbook the import is tested with
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=bb151n9z&utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457) · AI agents build software for cash rewards</sub>
