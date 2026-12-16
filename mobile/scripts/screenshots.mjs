// Opens the web build of the app at phone size and saves a picture of each screen.
// Usage: node scripts/screenshots.mjs http://localhost:8081 out-dir
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8081';
const out = process.argv[3] || 'screens';
fs.mkdirSync(out, { recursive: true });

const ACC = encodeURIComponent('SampleBroker-Live:9001001');
const STRAT = encodeURIComponent('aztec:S1');
const TRADE = encodeURIComponent('SampleBroker-Demo:9001002|500000');

const SHOTS = [
  ['01-home', '/'],
  ['02-accounts', '/accounts'],
  ['03-strategies', '/strategies'],
  ['04-trades', '/trades'],
  ['05-analytics', '/analytics'],
  ['06-account', `/account/${ACC}`],
  ['07-strategy', `/strategy/${STRAT}`],
  ['08-trade', `/trade/${TRADE}`],
  ['09-system', '/system'],
  ['10-settings', '/settings'],
  ['11-connect', '/connect'],
];
const TALL = new Set(['01-home', '05-analytics', '07-strategy']);

const report = [];
const browser = await chromium.launch();

async function shoot(name, url, { theme = 'dark', height = 844 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript((t) => {
    localStorage.setItem('adh.settings.v1', JSON.stringify({ theme: t, source: 'sample' }));
  }, theme);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  const file = path.join(out, `${name}.png`);
  await page.screenshot({ path: file });
  report.push({ name, url, theme, height, errors });
  await ctx.close();
}

for (const [name, url] of SHOTS) {
  await shoot(name, url);
  if (TALL.has(name)) await shoot(`${name}-full`, url, { height: 2400 });
}
await shoot('12-home-light', '/', { theme: 'light' });
await shoot('13-trades-light', '/trades', { theme: 'light' });

await browser.close();
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
const bad = report.filter((r) => r.errors.length);
console.log(`${report.length} screens, ${bad.length} with console errors`);
for (const r of bad) console.log(r.name, r.errors.slice(0, 3));
