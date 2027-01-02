// Plays First Week in a phone-sized Chrome on a static build and fails on any
// page error, sideways scroll or broken step. With real covers and clips switched
// off (src/lib/realMedia.ts), it also fails if a page asks any outside site for
// anything. With them on, store lookups are answered with made-up covers, so the
// run never depends on Apple or Deezer.
// Usage: node scripts/phone-play.mjs <out dir> [shots dir]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const [outDir = 'out', shotsDir = 'shots'] = process.argv.slice(2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.ico': 'image/x-icon', '.png': 'image/png' };
fs.mkdirSync(shotsDir, { recursive: true });

function serve(dir) {
  const root = path.resolve(dir);
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      let file = path.resolve(root, `.${url}`);
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) {
        res.writeHead(404, { 'content-type': 'text/html' });
        const page = path.join(root, '404.html');
        return res.end(fs.existsSync(page) ? fs.readFileSync(page) : '');
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const SWITCHES = fs.readFileSync('src/lib/realMedia.ts', 'utf8');
const covers = /REAL_COVERS: boolean = true/.test(SWITCHES);
const clips = /SONG_CLIPS: boolean = true/.test(SWITCHES);
/** Every request that left for another site. */
const outside = [];

const failures = [];
const check = (ok, message) => { if (!ok) { failures.push(message); console.log(`FAIL ${message}`); } else console.log(`ok   ${message}`); };

const server = await serve(outDir);
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();

async function phone({ width = 390, height = 844, motion = 'reduce' } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: motion,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36',
  });
  const lookups = { apple: 0, deezer: 0 };
  const cover = (text) => {
    let hash = 0;
    for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return `https://covers.test/${hash % 360}/100x100bb.jpg`;
  };
  await context.route(/^https:\/\/(?!127)/, async (route) => {
    const url = new URL(route.request().url());
    outside.push(url.hostname);
    if (url.hostname === 'itunes.apple.com') {
      lookups.apple += 1;
      const term = url.searchParams.get('term') ?? '';
      const album = url.searchParams.get('entity') === 'album';
      // An album search answers with the exact words asked for, so the game's own title check still runs.
      const results = album
        ? term.split(' ').map((_, at, words) => ({ collectionName: words.slice(0, at).join(' '), artistName: words.slice(at).join(' '), artworkUrl100: cover(term) }))
        : [{ trackName: term, artistName: term, previewUrl: 'https://covers.test/clip.m4a', artworkUrl100: cover(term) }];
      return route.fulfill({ contentType: 'text/javascript', body: `${url.searchParams.get('callback')}(${JSON.stringify({ results })})` });
    }
    if (url.hostname === 'api.deezer.com') {
      lookups.deezer += 1;
      return route.fulfill({ contentType: 'text/javascript', body: `${url.searchParams.get('callback')}({"data":[]})` });
    }
    if (route.request().resourceType() === 'image') {
      const hue = Number(url.pathname.split('/')[1]) || [...url.pathname].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="hsl(${hue} 55% 45%)"/><circle cx="6" cy="4" r="3" fill="hsl(${(hue + 60) % 360} 60% 65%)"/></svg>` });
    }
    return route.abort();
  });
  // Sharing goes to a variable instead of the phone's share sheet, so the links can be opened.
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.__copied = text; } }, configurable: true });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return { context, page, errors, lookups };
}

let shotNumber = 0;
async function shot(page, name, fullPage = false) {
  await page.waitForTimeout(350);
  shotNumber += 1;
  const file = path.join(shotsDir, `${String(shotNumber).padStart(2, '0')}-${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 45, fullPage, scale: 'css' });
  // Against the phone's own width: a page that is too wide makes the phone zoom out, and innerWidth grows with it.
  const wide = (await page.evaluate(() => document.documentElement.scrollWidth)) - page.viewportSize().width;
  check(wide <= 0, `${name}: no sideways scroll (${wide}px)`);
}

async function step(name, run) {
  try { await run(); } catch (error) { check(false, `${name}: ${String(error.message).split('\n').slice(0, 4).join(' ')} ${String(error.stack).match(/phone-play-steps\.mjs:\d+/g)?.join(' ') ?? ''}`); }
}

const pickCards = (page) => page.getByRole('button', { name: /^Pick .* for \$/ });
const PLAY = await import(path.resolve('scripts/phone-play-steps.mjs'));
await PLAY.default({ origin, phone, shot, step, check, pickCards });
const BID = await import(path.resolve('scripts/bid-play-steps.mjs'));
await BID.default({ origin, phone, shot, step, check, covers, clips, preview: fs.existsSync(path.join(outDir, 'bid-preview')) });

check(!outside.some((host) => /spotify|youtube/.test(host)), 'no page loads a Spotify or YouTube player');
if (!covers && !clips) check(outside.length === 0, `no page asks another site for anything ${[...new Set(outside)].join(', ')}`);

await browser.close();
server.close();
console.log(failures.length ? `\n${failures.length} problem(s):\n- ${failures.join('\n- ')}` : '\nEverything passed.');
process.exit(failures.length ? 1 : 0);
