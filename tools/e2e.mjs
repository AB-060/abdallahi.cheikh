// End-to-end check of the experience in a real GPU-backed Chromium (Playwright, headless).
//   npm run dev   (in another terminal)      then   npm run test:e2e [-- --url http://localhost:5173]
// Produces docs/screenshots/*.jpg and docs/testing/e2e-report.json.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';

const URL = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : 'http://localhost:5173';
const ONLY = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const SHOTS = 'docs/screenshots';
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync('docs/testing', { recursive: true });
const GPU = ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'];
const SECTIONS = ['identity', 'about', 'skills', 'projects', 'contact'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profiles = [
  { name: 'desktop', ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  { name: 'tablet', ctx: { ...devices['iPad Pro 11'], userAgent: undefined } },
  { name: 'mobile', ctx: { ...devices['Pixel 7'], userAgent: undefined } },
  { name: 'reduced', ctx: { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' } },
  { name: 'still', still: true, ctx: { viewport: { width: 1440, height: 900 } } },
  { name: 'still-mobile', still: true, ctx: { ...devices['Pixel 7'], userAgent: undefined } },
].filter((p) => !ONLY || p.name === ONLY);

async function fps(page, ms = 3000) {
  return page.evaluate(
    (ms) =>
      new Promise((res) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t0 < ms) requestAnimationFrame(f);
          else res(Math.round((n * 1000) / (performance.now() - t0)));
        };
        requestAnimationFrame(f);
      }),
    ms,
  );
}

async function scrollToSection(page, i) {
  await page.evaluate((i) => {
    const el = document.querySelectorAll('[data-section]')[i];
    const vh = window.innerHeight;
    const y = i === 0 ? 0 : el.offsetTop + Math.max(0, (el.offsetHeight - vh) / 2);
    window.scrollTo(0, y);
  }, i);
}

const state = (page) => page.evaluate(() => ({ ...window.__exp.getUi(), progress: window.__exp.motion.progress, smooth: window.__exp.motion.smooth, enter: window.__exp.motion.enter }));

const report = { url: URL, date: new Date().toISOString(), runs: [] };
const browser = await chromium.launch({ headless: true, args: GPU });
// a browser without WebGL: the site must fall back to the pre-rendered version of the same scenes
const noGL = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-webgl', '--disable-3d-apis'] });

for (const prof of profiles) {
  const run = { profile: prof.name, console: [], pageErrors: [], failedRequests: [], checks: [], fps: {} };
  const ctx = await (prof.still ? noGL : browser).newContext(prof.ctx);
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && run.console.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => run.pageErrors.push(String(e)));
  page.on('requestfailed', (r) => run.failedRequests.push(`${r.url()} ${r.failure()?.errorText}`));
  const check = (name, ok, detail = '') => run.checks.push({ name, ok: !!ok, detail });

  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.gate.is-ready', { timeout: 90000 });
  run.loadMs = Date.now() - t0;
  await sleep(2500); // loader curtain fade
  const s0 = await state(page);
  if (prof.still) check('no WebGL: pre-rendered scene shown, no canvas', (await page.locator('.stills').count()) === 1 && (await page.locator('canvas').count()) === 0);
  check('loaded, gate shown, scroll locked', s0.loaded && !s0.entered && (await page.evaluate(() => document.documentElement.classList.contains('is-locked'))));
  await page.mouse.move(prof.ctx.viewport?.width ? prof.ctx.viewport.width * 0.62 : 300, 300);
  await page.screenshot({ path: `${SHOTS}/${prof.name}-01-intro.jpg`, quality: 85 });
  run.fps.intro = await fps(page);

  if (!prof.still && prof.name !== 'reduced') {
    let auto = false;
    for (let k = 0; k < 16 && !auto; k++) {
      auto = await page.evaluate(() => window.__exp.avatar.actions.SmokeGesture.isRunning());
      if (!auto) await sleep(500);
    }
    check('the avatar smokes on his own (SmokeGesture without a click)', auto);
  }

  // enter
  await page.click('.gate');
  await sleep(prof.name === 'reduced' ? 600 : 2300);
  await page.screenshot({ path: `${SHOTS}/${prof.name}-02-enter-transition.jpg`, quality: 85 });
  await page.waitForFunction(() => window.__exp.getUi().entered, null, { timeout: 15000 });
  await sleep(1800);
  const s1 = await state(page);
  check('entered after click, scroll unlocked', s1.entered && s1.enter === 1 && !(await page.evaluate(() => document.documentElement.classList.contains('is-locked'))));
  await page.screenshot({ path: `${SHOTS}/${prof.name}-03-identity.jpg`, quality: 85 });
  run.fps.identity = await fps(page);

  // forward through every section
  for (let i = 1; i < SECTIONS.length; i++) {
    await scrollToSection(page, i);
    await sleep(prof.name === 'reduced' ? 1200 : 3200);
    const s = await state(page);
    check(`scroll → ${SECTIONS[i]} (progress ${s.progress.toFixed(2)}, section ${s.section})`, Math.abs(s.progress - i) < 0.05 && s.section === i && Math.abs(s.smooth - i) < 0.12);
    if (prof.still) {
      const op = await page.evaluate((n) => getComputedStyle(document.querySelector(`[data-frame="${n}"]`)).opacity, SECTIONS[i]);
      check(`still frame "${SECTIONS[i]}" fully shown (opacity ${op})`, Number(op) > 0.97);
    }
    await page.screenshot({ path: `${SHOTS}/${prof.name}-${String(i + 3).padStart(2, '0')}-${SECTIONS[i]}.jpg`, quality: 85 });
    if (prof.name === 'desktop') run.fps[SECTIONS[i]] = await fps(page, 2000);

    // desktop interactions: click the avatar in About (smoke gesture), hover a skill in Skills
    if (prof.name === 'desktop' && i === 1) {
      await page.evaluate(() => (window.__exp.noAutoSmoke = true));
      await sleep(7500); // let any automatic drag finish
      let hit = null;
      for (const [x, y] of [[1050, 450], [1060, 520], [1040, 600], [1000, 500], [1100, 480]]) {
        await page.mouse.click(x, y);
        await sleep(300);
        if (await page.evaluate(() => window.__exp.avatar.actions.SmokeGesture.isRunning())) { hit = [x, y]; break; }
      }
      check(`click on the avatar plays SmokeGesture (at ${hit})`, hit);
      await sleep(2200);
      await page.screenshot({ path: `${SHOTS}/${prof.name}-04b-about-smoke-gesture.jpg`, quality: 85 });
      await sleep(6500);
      const back = await page.evaluate(() => ({ g: window.__exp.avatar.actions.SmokeGesture.isRunning(), w: window.__exp.avatar.actions.Idle.getEffectiveWeight() }));
      check('gesture returns to Idle', !back.g && back.w > 0.99);
      await page.mouse.click(300, 450);
      await sleep(300);
      check('click on a text panel does not trigger the gesture', !(await page.evaluate(() => window.__exp.avatar.actions.SmokeGesture.isRunning())));
    }
    if (prof.name === 'desktop' && i === 2) {
      await page.hover('.skills__group li >> nth=1');
      await sleep(400);
      check('hovering a skill in the list selects its 3D word (motion.hoverSkill)', (await page.evaluate(() => window.__exp.motion.hoverSkill)) === 1);
      await page.mouse.move(10, 10);
    }
  }
  // project cards further down (desktop only): screenshot a mid-projects frame
  if (prof.name === 'desktop') {
    await page.evaluate(() => {
      const el = document.querySelectorAll('.project')[2];
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140);
    });
    await sleep(2600);
    await page.screenshot({ path: `${SHOTS}/${prof.name}-06b-projects-cards.jpg`, quality: 85 });
  }

  // reverse: back up through the sections, the scene must return to the same states
  for (let i = SECTIONS.length - 2; i >= 0; i--) {
    await scrollToSection(page, i);
    await sleep(prof.name === 'reduced' ? 1200 : 3000);
    const s = await state(page);
    check(`reverse → ${SECTIONS[i]} (progress ${s.progress.toFixed(2)})`, Math.abs(s.progress - i) < 0.05 && Math.abs(s.smooth - i) < 0.12);
  }
  await page.screenshot({ path: `${SHOTS}/${prof.name}-99-identity-after-reverse.jpg`, quality: 85 });

  if (prof.still) {
    report.runs.push(run);
    await ctx.close();
    console.log(`[${prof.name}] load ${run.loadMs} ms`);
    for (const c of run.checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'} ${c.name}`);
    for (const m of [...run.console, ...run.pageErrors, ...run.failedRequests]) console.log('  !', m);
    continue;
  }
  // avatar animation check: Idle + SmokeDrift running, mixer time advancing, smoke morphs moving
  const anim = await page.evaluate(async () => {
    const a = window.__exp.avatar;
    const smoke = a.scene.getObjectByName('Smoke');
    const w0 = smoke?.morphTargetInfluences ? [...smoke.morphTargetInfluences] : [];
    const t0 = a.mixer.time;
    await new Promise((r) => setTimeout(r, 1500));
    const w1 = smoke?.morphTargetInfluences ? [...smoke.morphTargetInfluences] : [];
    return {
      idle: a.actions.Idle?.isRunning() || a.actions.SmokeGesture?.isRunning(), // he may be mid-drag
      drift: a.actions.SmokeDrift?.isRunning(),
      dt: a.mixer.time - t0,
      smokeVisible: !!smoke?.visible,
      morphDelta: w0.reduce((s, v, i) => s + Math.abs(v - w1[i]), 0),
      cigarette: !!a.scene.getObjectByName('Cigarette'),
    };
  });
  check(`Idle (or the smoking gesture) playing (mixer +${anim.dt.toFixed(2)} s)`, anim.idle && anim.dt > 1);
  check(`smoke visible and drifting (morph delta ${anim.morphDelta.toFixed(3)})`, anim.drift && anim.smokeVisible && anim.morphDelta > 0.001);
  check('cigarette present', anim.cigarette);

  report.runs.push(run);
  await ctx.close();
  console.log(`[${prof.name}] load ${run.loadMs} ms, fps ${JSON.stringify(run.fps)}`);
  for (const c of run.checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'} ${c.name}`);
  for (const m of [...run.console, ...run.pageErrors, ...run.failedRequests]) console.log('  !', m);
}
await browser.close();
await noGL.close();

// external links (from the content file, via the built DOM of the last run is not needed)
const src = fs.readFileSync('src/content/profile.ts', 'utf8');
const links = [...new Set([...src.matchAll(/https:\/\/[^'"\s]+/g)].map((m) => m[0]))];
report.links = [];
for (const l of links) {
  try {
    const r = await fetch(l, { method: 'GET', redirect: 'follow' });
    report.links.push({ url: l, status: r.status });
  } catch (e) {
    report.links.push({ url: l, status: String(e) });
  }
}
for (const l of report.links) console.log(`  link ${l.status} ${l.url}`);
fs.writeFileSync('docs/testing/e2e-report.json', JSON.stringify(report, null, 2));
const failed = report.runs.flatMap((r) => r.checks.filter((c) => !c.ok)).length + report.links.filter((l) => l.status !== 200).length;
console.log(failed ? `${failed} problem(s)` : 'ALL CHECKS PASSED');
process.exit(failed ? 1 : 0);
