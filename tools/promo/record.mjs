/**
 * Deterministic frame recorder for the promo reel.
 *
 * Opens the deployed site in a 1920×1080 desktop viewport (headless: no browser chrome) and
 * captures it frame by frame on a virtual clock: once the scene is ready, page time only advances
 * when the recorder steps it (two 1/60 s ticks per 30 fps output frame), so every frame is rendered
 * completely whatever the machine's speed, and camera moves stay perfectly smooth.
 *
 * Nothing on the site is changed: the clock hook and the optional CSS are injected into this
 * browser only.
 *
 *   node tools/promo/record.mjs <take> <outDir> [url]
 *   takes: intro | journey | closing
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [take, outDir, url = 'https://abdallahi-cheikh.vercel.app/'] = process.argv.slice(2);
if (!take || !outDir) throw new Error('usage: record.mjs <intro|journey|closing> <outDir> [url]');
fs.mkdirSync(outDir, { recursive: true });

const FPS = 30;
const SUB = 2; // virtual ticks per output frame (keeps the page's own frame-rate monitor at 60)

const clockHook = () => {
  const rNow = performance.now.bind(performance);
  const rDate = Date.now.bind(Date);
  const rRAF = window.requestAnimationFrame.bind(window);
  const rCAF = window.cancelAnimationFrame.bind(window);
  let frozen = false;
  let vt = 0;
  let vt0 = 0;
  let d0 = 0;
  let id = 1;
  const q = new Map();
  performance.now = () => (frozen ? vt : rNow());
  Date.now = () => (frozen ? d0 + (vt - vt0) : rDate());
  window.requestAnimationFrame = (cb) => {
    if (!frozen) return rRAF(cb);
    const i = id++;
    q.set(i, cb);
    return -i;
  };
  window.cancelAnimationFrame = (i) => (i < 0 ? q.delete(-i) : rCAF(i));
  window.__vt = {
    freeze() {
      vt = vt0 = rNow();
      d0 = rDate();
      frozen = true;
    },
    step(ms) {
      vt += ms;
      const cbs = [...q.values()];
      q.clear();
      for (const cb of cbs) {
        try {
          cb(vt);
        } catch (e) {
          console.error(e);
        }
      }
    },
    realFrame: () => new Promise((r) => rRAF(() => r())),
  };
};

// recording-only CSS: no scrollbar; the closing take hides the gate's text so the video's own
// closing titles can sit over the real portal
const css = {
  common: `html{scrollbar-width:none} ::-webkit-scrollbar{display:none}`,
  intro: `.gate__cta{opacity:0!important}`,
  closing: `.gate *{opacity:0!important} .hud,.rail,header{opacity:0!important}`,
};

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const ctx = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  reducedMotion: 'no-preference',
});
await ctx.addInitScript(clockHook);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('pageerror', String(e).slice(0, 200)));
page.on('console', (m) => m.type() === 'error' && console.error('console', m.text().slice(0, 200)));

await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.addStyleTag({ content: css.common + (css[take] ?? '') });
await page.waitForSelector('.gate.is-ready', { timeout: 180000 });
await page.waitForTimeout(3000); // loader fade-out (real time) and GitHub cards
await page.evaluate(() => window.__vt.freeze());

let n = 0;
const vstep = async (k = SUB) => {
  for (let i = 0; i < k; i++) {
    await page.evaluate(() => window.__vt.realFrame());
    await page.evaluate((ms) => window.__vt.step(ms), 1000 / (FPS * SUB));
  }
};
const shot = async () => {
  await page.evaluate(() => window.__vt.realFrame());
  await page.screenshot({ path: path.join(outDir, `f${String(n++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 95 });
};
/** advance and capture `sec` seconds; `scroll(t)` (0..1 over the segment) sets scrollY per frame */
const run = async (sec, scroll) => {
  const frames = Math.round(sec * FPS);
  for (let f = 0; f < frames; f++) {
    if (scroll) {
      const y = Math.round(scroll(f / Math.max(1, frames - 1)));
      await page.evaluate((y) => window.scrollTo(0, y), y);
    }
    await vstep();
    await shot();
  }
};
const warm = async (sec) => {
  for (let f = 0; f < Math.round(sec * FPS); f++) await vstep();
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

// scroll positions of each section's shot (same rule as src/lib/journey.ts)
const anchors = async () =>
  page.evaluate(() => {
    const vh = innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const out = {};
    for (const s of document.querySelectorAll('[data-section]')) {
      const lead = s.querySelector('[data-lead]');
      let a = s.offsetTop + Math.max(0, (s.offsetHeight - vh) / 2);
      if (lead && s.dataset.anchor === 'lead') a = lead.getBoundingClientRect().top + scrollY - vh * 0.12;
      out[s.dataset.section] = { a: Math.min(max, Math.max(0, a)), top: s.offsetTop, h: s.offsetHeight };
    }
    out.max = max;
    return out;
  });

if (take === 'intro' || take === 'closing') {
  await warm(1);
  await run(Number(process.env.SEC) || (take === 'intro' ? 14 : 16));
} else if (take === 'journey') {
  await warm(0.5);
  await page.keyboard.press('Enter');
  // every segment has its final duration: the editor plays this take at 1× (no retiming)
  await run(6.5); // enter sweep (4.2 s) and the Identity section           → video 5–11.5
  const A = await anchors();
  fs.writeFileSync(path.join(outDir, 'anchors.json'), JSON.stringify(A, null, 1));
  const seg = async (sec, from, to) => run(sec, (t) => lerp(from, to, ease(t)));
  const vh = 1080;
  const aboutEnd = Math.max(A.about.a, A.about.top + A.about.h - vh);
  const skillsEnd = Math.max(A.skills.a, A.skills.top + A.skills.h - vh);
  const projStart = A.projects.top - 40; // arrive on the heading and the first cards
  const projEnd = A.projects.top + A.projects.h - vh;
  await seg(2.4, 0, A.about.a); // → About                                 → video 11.5–20
  await seg(2.0, A.about.a, aboutEnd);
  await seg(2.0, aboutEnd, A.skills.a); // → Skills
  await seg(2.1, A.skills.a, skillsEnd);
  await seg(2.0, skillsEnd, projStart); // → Projects                      → video 20–29
  await seg(7.0, projStart, projEnd);
  await seg(2.6, projEnd, A.max); // → Contact                            → video 29–35.5 (+ dissolve)
  await run(5.2, () => A.max);
}
console.log(`${take}: ${n} frames → ${outDir}`);
await browser.close();
