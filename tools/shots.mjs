// Takes the screenshots in shots.json: serves app/ on a local port, opens each view in headless Chrome over the
// DevTools protocol (Node's own WebSocket, nothing installed) and saves what the browser painted, untouched.
//
//   node tools/shots.mjs                  every shot in shots.json, into screenshots/
//   node tools/shots.mjs --out tmp-shots  the same, into another folder
//   node tools/shots.mjs --only '#/bills' --width 390 --height 844 --out tmp-shots   one ad-hoc view
//
// CHROME names the browser when it is not in a usual place.

import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const appDir = join(root, 'app');
const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const outDir = resolve(root, flag('--out', 'screenshots'));

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };

function serveApp() {
  const server = createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(join(appDir, path));
    if (!file.startsWith(appDir + sep) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end('not found');
      return;
    }
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(file).pipe(response);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

function findChrome() {
  const places = [
    process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  const found = places.find((place) => place && existsSync(place));
  if (!found) throw new Error('No Chrome found: set CHROME to its path');
  return found;
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function debuggerAddress(port) {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const reply = await fetch(`http://127.0.0.1:${port}/json/version`);
      return (await reply.json()).webSocketDebuggerUrl;
    } catch {
      await pause(125);
    }
  }
  throw new Error('Chrome did not open its debugging port');
}

/** A DevTools connection: send(method, params, sessionId) resolves with the result. */
function connect(address) {
  const socket = new WebSocket(address);
  const waiting = new Map();
  let nextId = 1;
  socket.addEventListener('message', (message) => {
    const reply = JSON.parse(message.data);
    if (reply.method === 'Runtime.exceptionThrown') problems.push(reply.params.exceptionDetails.exception?.description ?? reply.params.exceptionDetails.text);
    if (reply.method === 'Runtime.consoleAPICalled' && reply.params.type === 'error') problems.push(reply.params.args.map((arg) => arg.value ?? arg.description).join(' '));
    if (!reply.id || !waiting.has(reply.id)) return;
    const { done, fail } = waiting.get(reply.id);
    waiting.delete(reply.id);
    if (reply.error) fail(new Error(reply.error.message));
    else done(reply.result);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      const id = nextId++;
      waiting.set(id, { done, fail });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  return new Promise((done, fail) => {
    socket.addEventListener('open', () => done({ send, close: () => socket.close() }));
    socket.addEventListener('error', () => fail(new Error('Could not reach Chrome')));
  });
}

async function takeShot(chrome, origin, shot) {
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  const tab = (method, params) => chrome.send(method, params, sessionId);
  const { width, height } = shot.viewport;
  await tab('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await tab('Page.enable');
  await tab('Runtime.enable');
  await tab('Page.navigate', { url: `${origin}/${shot.path}` });
  const evaluate = async (expression) => (await tab('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
  const until = async (expression, tries = 100) => {
    for (let attempt = 0; attempt < tries; attempt++) {
      if ((await evaluate(expression)) === true) return true;
      await pause(100);
    }
    return false;
  };
  await until('window.__shotReady === true && document.fonts.status === "loaded"');
  // Steps before the picture: use the site's own controls, as a visitor would.
  for (const selector of shot.click ?? []) {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    await pause(250);
  }
  if (shot.upload) {
    const { root: page } = await tab('DOM.getDocument');
    const { nodeId } = await tab('DOM.querySelector', { nodeId: page.nodeId, selector: shot.upload.selector });
    await tab('DOM.setFileInputFiles', { nodeId, files: [resolve(root, shot.upload.file)] });
  }
  if (shot.waitFor && !(await until(`document.querySelector(${JSON.stringify(shot.waitFor)}) !== null`, 900))) console.log(`  never appeared: ${shot.waitFor}`);
  if (shot.print) console.log(await evaluate(shot.print));
  if (shot.scrollTo) await evaluate(`document.querySelector(${JSON.stringify(shot.scrollTo)})?.scrollIntoView({ block: 'start' })`);
  if (shot.full) {
    const tall = Math.min(7000, await evaluate('document.documentElement.scrollHeight'));
    await tab('Emulation.setDeviceMetricsOverride', { width, height: tall, deviceScaleFactor: 1, mobile: width < 600 });
  }
  await pause(350);
  const jpeg = shot.file.endsWith('.jpg');
  const image = await tab('Page.captureScreenshot', jpeg ? { format: 'jpeg', quality: 90 } : { format: 'png' });
  const file = join(outDir, shot.file);
  writeFileSync(file, Buffer.from(image.data, 'base64'));
  await chrome.send('Target.closeTarget', { targetId });
  return `${shot.file}  ${width} x ${height}  ${statSync(file).size.toLocaleString('en-US')} bytes  ${shot.path}`;
}

// One ad-hoc view for checking the site while building: --full for the whole page, --click <selector>, --upload <file>
// into the statement chooser, --wait <selector> and --print <expression> to read something back.
const adHoc = {
  file: flag('--name', 'view.jpg'),
  path: flag('--only'),
  viewport: { width: Number(flag('--width', 1280)), height: Number(flag('--height', 800)) },
  scrollTo: flag('--scroll', undefined),
  full: args.includes('--full'),
  click: args.includes('--click') ? [flag('--click')] : undefined,
  upload: args.includes('--upload') ? { selector: '#statement-file', file: flag('--upload') } : undefined,
  waitFor: flag('--wait', undefined),
  print: flag('--print', undefined),
};
const problems = [];
const shots = args.includes('--only') ? [adHoc] : JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

mkdirSync(outDir, { recursive: true });
const server = await serveApp();
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = mkdtempSync(join(tmpdir(), 'fourwalls-shots-'));
const port = 9300 + Math.floor(Math.random() * 400);
const browser = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });

try {
  const chrome = await connect(await debuggerAddress(port));
  for (const shot of shots) console.log(await takeShot(chrome, origin, shot));
  for (const problem of problems) console.log(`  page error: ${problem}`);
  chrome.close();
} finally {
  browser.kill();
  server.close();
  await pause(400);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // Chrome may still hold its profile for a moment on Windows; the temp folder is cleared by the system later.
  }
}
