/**
 * Closing titles for the promo video, set in the site's own typography and layout: the deployed
 * intro gate is opened at 1920×1080, its copy is swapped for the closing lines, and each column is
 * saved as a transparent 1920×1080 layer (left, right, bottom) for the editor to animate.
 *
 *   node tools/promo/titles.mjs <outDir> [url]
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [outDir, url = 'https://abdallahi-cheikh.vercel.app/'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForSelector('.gate.is-ready', { timeout: 180000 });
await page.waitForTimeout(4000); // gate reveal animations finished
await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  q('.gate__welcome').textContent = 'EXPLORE MY DIGITAL WORLD';
  q('.gate__tagline').style.display = 'none';
  q('.gate__roles').textContent = 'DEVELOPER · CYBERSECURITY · NETWORKING';
  q('.gate__label').textContent = 'abdallahi-cheikh.vercel.app';
  const st = document.createElement('style');
  st.textContent = `html,body,#root{background:transparent!important} canvas,.hud,.rail,.loader{display:none!important}
    .gate{background:transparent!important} .gate::before,.gate::after{display:none!important}
    .gate *{animation:none!important;transition:none!important}`;
  document.head.append(st);
});
const layers = { left: '.gate__col--left', right: '.gate__col--right', bottom: '.gate__cta' };
for (const [name, sel] of Object.entries(layers)) {
  await page.evaluate(
    ({ sel, all }) => {
      for (const s of all) document.querySelector(s).style.visibility = s === sel ? 'visible' : 'hidden';
      const st = document.querySelector('.gate__statement');
      if (st) st.style.visibility = 'hidden';
    },
    { sel, all: Object.values(layers) },
  );
  await page.screenshot({ path: path.join(outDir, `title-${name}.png`), omitBackground: true });
}
console.log('titles →', outDir);
await browser.close();
