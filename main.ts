// Hands in Fourwalls, a household budget site. The site is app/: static files a browser opens at app/index.html, with
// no build step and nothing fetched from another origin. This program copies app/ and screenshots/ to the output
// directory and writes dossier.json there with the kit's own library (vendor/makefun-frontend.ts, unchanged), which is
// what the judge reads. Node 22, standard library only.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts     hand in to ./out instead of /output
//   node serve.ts                                            open the site at http://localhost:8080
//   node tools/shots.mjs                                     retake the screenshots listed in shots.json

import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-frontend.ts';

const repository = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's limits: 160 KiB of source text in the dossier, 4 screenshots of 256 KiB, 993 entries and 16 MiB in app/.
const limits: DossierCaps = { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 };

/** Every file under `directory` with its size, for the summary printed after a hand-in. */
function filesUnder(directory: string, prefix = ''): { path: string; bytes: number }[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    return entry.isDirectory() ? filesUnder(join(directory, entry.name), path) : [{ path, bytes: statSync(join(directory, entry.name)).size }];
  });
}

mkdirSync(output, { recursive: true });
cpSync(join(repository, 'app'), join(output, 'app'), { recursive: true });
cpSync(join(repository, 'screenshots'), join(output, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(output, 'dossier.json'), buildDossier(output, limits));
} catch (problem) {
  if (!(problem instanceof DossierError)) throw problem;
  // The grader does not show a run's output, so a refusal is spelled out here for a local run to read.
  const largest = filesUnder(join(output, 'app')).sort((a, b) => b.bytes - a.bytes).slice(0, 3);
  console.error(`main.ts: no dossier.json written. buildDossier refused the entry: ${problem.message}`);
  console.error(`  screenshots: ${filesUnder(join(output, 'screenshots')).map((file) => `${file.path} (${file.bytes} bytes)`).join(', ')}`);
  console.error(`  largest app files: ${largest.map((file) => `${file.path} (${file.bytes} bytes)`).join(', ')}`);
  process.exitCode = 1;
}
