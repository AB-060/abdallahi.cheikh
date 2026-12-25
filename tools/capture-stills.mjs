// Renders clean frames of every scene (no DOM overlay) from the real 3D scene, for the
// still version shown to browsers without WebGL. Needs `npm run dev` running.
//   node tools/capture-stills.mjs [--url http://localhost:5173]
import { chromium } from 'playwright';
import fs from 'node:fs';

const URL = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://localhost:5173';
const OUT = 'public/stills';
fs.mkdirSync(OUT, { recursive: true });
// [name, enter, progress, smoking]: smoking frames catch the hand at the lips
const FRAMES = [
  ['intro', 0, 0],
  ['intro-smoke', 0, 0, true],
  ['rise', 0.5, 0],
  ['identity', 1, 0],
  ['about', 1, 1],
  ['about-smoke', 1, 1, true],
  ['skills', 1, 2],
  ['projects', 1, 3],
  ['contact', 1, 4],
];
const LAYOUTS = [
  ['desktop', { width: 1600, height: 1000 }],
  ['portrait', { width: 720, height: 1280 }],
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [layout, viewport] of LAYOUTS) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  await page.goto(URL);
  await page.waitForFunction(() => window.__exp?.getUi().loaded && window.__exp.avatar, null, { timeout: 90000 });
  await page.evaluate(() => (window.__exp.noAutoSmoke = true));
  await page.addStyleTag({ content: '.journey-wrap,.hud,.rail,.gate,.loader,.vignette,.grain{display:none!important}' });
  for (const [name, enter, progress, smoking] of FRAMES) {
    await page.evaluate(([e, p]) => {
      const m = window.__exp.motion;
      m.enter = e;
      m.progress = p;
      m.pointer.x = 0;
      m.pointer.y = 0;
    }, [enter, progress]);
    await sleep(4000); // let the damped camera settle
    if (smoking) {
      await page.evaluate(() => {
        const { actions } = window.__exp.avatar;
        const g = actions.SmokeGesture;
        g.reset();
        g.setLoop(2200, 1); // THREE.LoopOnce
        g.crossFadeFrom(actions.Idle, 0.5, false).play();
      });
      await sleep(2600); // hand at the lips
    }
    await page.screenshot({ path: `${OUT}/${layout}-${name}.jpg`, type: 'jpeg', quality: 80 });
    console.log(`${layout}-${name}`);
    if (smoking) await sleep(5500); // let the gesture finish and return to Idle
  }
  await page.close();
}
await browser.close();
