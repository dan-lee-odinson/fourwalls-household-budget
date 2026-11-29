// Walks the site in headless Chrome and saves one picture of each page, to look over while building:
//   node tools/walk.mjs [desktop|phone]   -> tmp-shots/<page>-<size>.jpg, plus any console errors it met.
// Pages can be listed after the size to walk only those.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const size = process.argv[2] === 'phone' ? { name: 'phone', width: 390, height: 844 } : { name: 'desktop', width: 1280, height: 800 };
const all = ['', 'budget', 'spending', 'import', 'bills', 'goals', 'debts', 'split', 'guides', 'guides/month-end-review', 'menu'];
const pages = process.argv.length > 3 ? process.argv.slice(3) : all;
const shots = fileURLToPath(new URL('./shots.mjs', import.meta.url));

for (const page of pages) {
  const name = `${page.replace(/\//g, '-') || 'overview'}-${size.name}.jpg`;
  const run = spawnSync(process.execPath, [shots, '--only', `#/${page}`, '--width', String(size.width), '--height', String(size.height), '--out', 'tmp-shots', '--name', name, '--full'], { encoding: 'utf8' });
  process.stdout.write(run.stdout || run.stderr);
}
