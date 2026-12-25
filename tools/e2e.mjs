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

// same anchors as src/lib/journey.ts (middle of the section, or its heading for data-anchor)
async function scrollToSection(page, i) {
  await page.evaluate((i) => {
    const all = document.querySelectorAll('[data-section]');
    const el = all[i];
    const vh = window.innerHeight;
    const narrow = matchMedia('(max-width: 900px)').matches;
    const lead = el.querySelector('[data-lead]');
    const useLead = lead && (el.dataset.anchor === 'lead' || (el.dataset.anchor === 'lead-narrow' && narrow));
    let y = i === 0 ? 0 : el.offsetTop + Math.max(0, (el.offsetHeight - vh) / 2);
    if (useLead) y = lead.getBoundingClientRect().top + window.scrollY - vh * (narrow ? 0.6 : 0.12);
    else if (i === all.length - 1) y = document.documentElement.scrollHeight;
    window.scrollTo(0, y);
  }, i);
}

// GitHub: tests never call the real API (rate limits, determinism). The desktop run gets a
// "live" answer built from the snapshot plus one new repository, one without a description and
// one excluded; every other run gets a network error and must fall back to the snapshot.
const SNAP = JSON.parse(fs.readFileSync('src/content/github-projects.json', 'utf8'));
const liveFixture = [
  ...SNAP.projects.map((p) => ({ name: p.name, description: p.description, html_url: p.url, homepage: p.homepage, language: p.language, topics: p.topics, pushed_at: p.pushedAt, fork: false, owner: { login: 'AB-060' } })),
  { name: 'e2e-new-repo', description: 'A repository created after the snapshot.', html_url: 'https://github.com/AB-060/e2e-new-repo', homepage: null, language: 'Go', topics: [], pushed_at: '2027-01-01T00:00:00Z', fork: false, owner: { login: 'AB-060' } },
  { name: 'e2e-no-description', description: null, html_url: 'https://github.com/AB-060/e2e-no-description', homepage: null, language: 'C', topics: [], pushed_at: '2027-01-01T00:00:00Z', fork: false, owner: { login: 'AB-060' } },
  { name: 'abdallahi.cheikh', description: 'excluded even with a description', html_url: 'https://github.com/AB-060/abdallahi.cheikh', homepage: null, language: 'Python', topics: [], pushed_at: '2027-01-01T00:00:00Z', fork: false, owner: { login: 'AB-060' } },
];

const state = (page) => page.evaluate(() => ({ ...window.__exp.getUi(), progress: window.__exp.motion.progress, smooth: window.__exp.motion.smooth, enter: window.__exp.motion.enter }));

const report = { url: URL, date: new Date().toISOString(), runs: [] };
const browser = await chromium.launch({ headless: true, args: GPU });
// a browser without WebGL: the site must fall back to the pre-rendered version of the same scenes
const noGL = await chromium.launch({ headless: true, args: ['--disable-gpu', '--disable-webgl', '--disable-3d-apis'] });

for (const prof of profiles) {
  const run = { profile: prof.name, console: [], pageErrors: [], failedRequests: [], checks: [], fps: {} };
  const ctx = await (prof.still ? noGL : browser).newContext(prof.ctx);
  const liveGithub = prof.name === 'desktop';
  await ctx.route('https://api.github.com/**', (r) =>
    liveGithub ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(liveFixture) }) : r.abort('internetdisconnected'),
  );
  const page = await ctx.newPage();
  let glbRequests = 0;
  page.on('request', (r) => r.url().includes('/models/character.glb') && glbRequests++);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && run.console.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => run.pageErrors.push(String(e)));
  page.on('requestfailed', (r) => !r.url().startsWith('https://api.github.com/') && run.failedRequests.push(`${r.url()} ${r.failure()?.errorText}`));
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

  if (!prof.still) {
    // the portal: centred on screen, inside the viewport, full body inside the circle
    const portal = await page.evaluate(() => {
      const { camera } = window.__exp.three;
      const p = window.__exp.portal;
      const a = window.__exp.avatar;
      const V = camera.position.constructor;
      const aspect = innerWidth / innerHeight;
      const head = a.scene.getObjectByName('head').getWorldPosition(new V());
      head.y += 0.17; // top of the head
      const feet = a.group.getWorldPosition(new V());
      const inside = [head, feet].map((v) => {
        v.project(camera);
        return Math.hypot((v.x - p.ndc.x) * aspect, v.y - p.ndc.y) / p.radius;
      });
      return { x: p.ndc.x, y: p.ndc.y, r: p.radius, aspect, inside };
    });
    const outer = portal.r * (1.435 / 1.3); // ticks reach R + 0.135
    check(`portal centred on screen (ndc ${portal.x.toFixed(4)}, ${portal.y.toFixed(4)})`, Math.abs(portal.x) < 0.01 && Math.abs(portal.y) < 0.01);
    check(`portal fully on screen (outer radius ${outer.toFixed(3)} of ${Math.min(1, portal.aspect).toFixed(3)})`, outer < Math.min(1, portal.aspect));
    check(`full avatar inside the portal (head ${portal.inside[0].toFixed(2)}, feet ${portal.inside[1].toFixed(2)} of the radius)`, Math.max(...portal.inside) < 0.95);
    run.portal = portal;
    const vw = prof.ctx.viewport.width, vh = prof.ctx.viewport.height;
    const pr = (portal.r * vh) / 2;
    if (prof.name === 'desktop' || prof.name === 'mobile') {
      await page.screenshot({ path: `${SHOTS}/${prof.name}-01d-binary-inside-portal.jpg`, quality: 88, clip: { x: Math.max(0, vw / 2 - pr * 0.95), y: Math.max(0, vh / 2 - pr * 0.95), width: Math.min(vw, pr * 0.8), height: Math.min(vh, pr * 1.9) } });
      if (vw / 2 - pr > 60) await page.screenshot({ path: `${SHOTS}/${prof.name}-01e-binary-outside-portal.jpg`, quality: 88, clip: { x: 0, y: 0, width: vw / 2 - pr * 1.12, height: vh } });
    }
    // remember the persistent objects, and sample smoke + binary field during the whole journey
    await page.evaluate(() => {
      const e = window.__exp;
      window.__start = {
        scene: e.three.scene, gl: e.three.gl, mixer: e.avatar.mixer, binary: e.binary.mesh, smoke: e.smoke.points,
        avatarScene: e.avatar.scene, census: e.census(), mixerTime: e.avatar.mixer.time, binTime: e.binary.material.uniforms.uTime.value,
      };
      window.__smokeMin = 1e9;
      window.__binMin = 1e9;
      window.__samples = 0;
      window.__drags = 0;
      let wasRunning = e.avatar.actions.SmokeGesture.isRunning();
      window.__sampler = setInterval(() => {
        const r = e.avatar.actions.SmokeGesture.isRunning();
        if (r && !wasRunning) window.__drags++;
        wasRunning = r;
        window.__smokeMin = Math.min(window.__smokeMin, e.smoke.state.alive);
        const b = e.binary.mesh;
        window.__binMin = Math.min(window.__binMin, b.visible && b.parent ? e.binary.material.uniforms.uGlobal.value : 0);
        window.__samples++;
      }, 100);
    });
  }

  if (!prof.still && prof.name !== 'reduced') {
    let auto = false;
    for (let k = 0; k < 46 && !auto; k++) { // first drag ~3.5 s after load, then every 16-21 s
      auto = await page.evaluate(() => window.__exp.avatar.actions.SmokeGesture.isRunning());
      if (!auto) await sleep(500);
    }
    check('the avatar smokes on his own (SmokeGesture without a click)', auto);
    // and keeps doing it: count drags over a long window later (see the end of the run)
    // inhale (hand at the lips, ember brighter) then exhale from the mouth
    let inh = false, exh = false;
    for (let k = 0; k < 170 && !inh; k++) { // up to one full cycle (~25 s)
      inh = await page.evaluate(() => window.__exp.smoke.state.inhale > 0.6);
      if (!inh) await sleep(150);
    }
    if (inh && ['desktop', 'mobile'].includes(prof.name)) await page.screenshot({ path: `${SHOTS}/${prof.name}-01b-smoking-inhale.jpg`, quality: 85 });
    for (let k = 0; k < 40 && !exh; k++) {
      exh = await page.evaluate(() => window.__exp.smoke.state.exhaling);
      if (!exh) await sleep(150);
    }
    if (exh && ['desktop', 'mobile'].includes(prof.name)) {
      await sleep(500);
      await page.screenshot({ path: `${SHOTS}/${prof.name}-01c-smoking-exhale.jpg`, quality: 85 });
    }
    check('inhale detected (cigarette at the lips)', inh);
    check('exhale from the mouth after the inhale', exh);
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
    if (prof.name === 'desktop' && i === 2) {
      // mid-transition frame: camera travelling, smoke still rising
      await sleep(700);
      await page.screenshot({ path: `${SHOTS}/${prof.name}-04c-transition-about-to-skills.jpg`, quality: 85 });
      await sleep(2500);
    } else await sleep(prof.name === 'reduced' ? 1200 : 3200);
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
      await page.evaluate(() => (window.__exp.noAutoSmoke = false)); // automatic smoking back on
    }
    if (prof.name === 'desktop' && i === 2) {
      await page.hover('.skillcat >> nth=1');
      await sleep(400);
      check('hovering a skill category selects its 3D word (motion.hoverSkill)', (await page.evaluate(() => window.__exp.motion.hoverSkill)) === 1);
      await page.click('.skillsx__filter.lvl-used');
      await sleep(300);
      const f = await page.evaluate(() => ({
        dimNotUsed: [...document.querySelectorAll('.skill:not(.lvl-used)')].every((e) => e.classList.contains('is-dim')),
        usedLit: [...document.querySelectorAll('.skill.lvl-used')].every((e) => !e.classList.contains('is-dim')),
        pressed: document.querySelector('.skillsx__filter.lvl-used').getAttribute('aria-pressed'),
      }));
      check('skills filter "Used in projects" dims every other skill', f.dimNotUsed && f.usedLit && f.pressed === 'true');
      await page.click('.skillsx__filter.lvl-all');
      await page.hover('.skill.lvl-used >> nth=0');
      await sleep(400);
      const tip = await page.evaluate(() => getComputedStyle(document.querySelector('.skill.lvl-used'), '::after').content);
      check(`hovering a used skill shows where it is used (${tip.slice(0, 40)}…)`, tip.length > 4 && tip !== 'none');
      await page.mouse.move(10, 10);
    }
  }
  // project cards further down (desktop only): screenshot a mid-projects frame
  if (prof.name === 'desktop') {
    await page.evaluate(() => {
      const el = document.querySelectorAll('.ghcard')[2];
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 140);
    });
    await sleep(2600);
    await page.screenshot({ path: `${SHOTS}/${prof.name}-06b-projects-cards.jpg`, quality: 85 });
  }

  if (!prof.still) await page.evaluate(() => (window.__mid = window.__exp.census()));
  // reverse: back up through the sections, the scene must return to the same states
  for (let i = SECTIONS.length - 2; i >= 0; i--) {
    await scrollToSection(page, i);
    await sleep(prof.name === 'reduced' ? 1200 : 3000);
    const s = await state(page);
    check(`reverse → ${SECTIONS[i]} (progress ${s.progress.toFixed(2)})`, Math.abs(s.progress - i) < 0.05 && Math.abs(s.smooth - i) < 0.12);
  }
  await page.screenshot({ path: `${SHOTS}/${prof.name}-99-identity-after-reverse.jpg`, quality: 85 });

  // content of About, Skills, Projects and Contact (DOM; same on every profile)
  {
    const prof_ = await page.evaluate(async () => {
      const q = (s) => document.querySelector(s);
      const about = q('[data-section=about]').textContent;
      const skills = q('[data-section=skills]');
      const projects = q('[data-section=projects]');
      const cards = [...projects.querySelectorAll('.ghcard:not(.ghcard--other)')];
      return {
        about,
        skillsText: skills.textContent,
        cats: [...skills.querySelectorAll('.skillcat__title')].map((e) => e.textContent),
        chips: skills.querySelectorAll('.skill').length,
        levels: { used: skills.querySelectorAll('.skill.lvl-used').length, exploring: skills.querySelectorAll('.skill.lvl-exploring').length, familiar: skills.querySelectorAll('.skill.lvl-familiar').length },
        byCat: Object.fromEntries([...skills.querySelectorAll('.skillcat')].map((c) => [c.querySelector('.skillcat__title').textContent, [...c.querySelectorAll('.skill')].map((li) => [li.firstChild.nextSibling ? li.childNodes[1].textContent : li.textContent, li.className.match(/lvl-(\w+)/)[1]])])),
        repos: cards.map((c) => c.dataset.repo),
        links: cards.map((c) => c.querySelector('a').href),
        others: projects.querySelectorAll('.ghcard--other').length,
        projectsText: projects.textContent,
        projectsTitle: q('#h-projects').textContent.trim(),
        pageText: document.body.textContent,
        forms: document.querySelectorAll('form, input, textarea, .cform').length,
        sendButton: /send message/i.test(document.body.textContent),
        socials: [...document.querySelectorAll('[data-section=contact] .social')].map((a) => ({ platform: a.dataset.platform, text: a.textContent, href: a.getAttribute('href'), target: a.target, rel: a.rel, svg: !!a.querySelector('svg') })),
      };
    });
    const aboutLines = [
      "I'm Abdallahi Med Sidina, a developer passionate about software engineering, cybersecurity and network technologies.",
      'My interests span application development, systems programming, network infrastructure and information security.',
      'ENGINEERING MINDSET.', 'SECURITY-CONSCIOUS DEVELOPMENT.', 'BUILDING PRACTICAL SOLUTIONS.',
    ];
    check('About: profile text and the six approach points', aboutLines.every((l) => prof_.about.toUpperCase().includes(l.toUpperCase())));
    check(`Skills: nine categories (${prof_.cats.length})`, prof_.cats.length === 9);
    check(`Skills: ${prof_.chips} skills, levels used ${prof_.levels.used} / exploring ${prof_.levels.exploring} / familiar ${prof_.levels.familiar}`, prof_.chips > 80);
    {
      const lvl = (cat, name) => prof_.byCat[cat]?.find(([n]) => n.trim() === name)?.[1];
      const all = (cat) => (prof_.byCat[cat] || []).every(([, l]) => l === 'used') && (prof_.byCat[cat] || []).length > 0;
      const dbs = ['MongoDB', 'Firebase', 'Supabase', 'PostgreSQL', 'SQL', 'Database Design', 'Data Modeling', 'Authentication', 'Database Integration'];
      const sys = ['Memory Management', 'C', 'C++', 'Rust', 'Linux', 'System Programming'];
      const badDb = dbs.filter((n) => lvl('Databases', n) !== 'used');
      const badSys = sys.filter((n) => lvl('Systems programming', n) !== 'used');
      check(`Skills: databases (incl. MongoDB and Firebase) all "used in projects"${badDb.length ? ' — not: ' + badDb.join(', ') : ''}`, !badDb.length);
      check(`Skills: Memory Management, C, C++, Rust, Linux, System Programming "used in projects"${badSys.length ? ' — not: ' + badSys.join(', ') : ''}`, !badSys.length);
      check('Skills: every Networking, Cybersecurity and Development tools skill "used in projects"', all('Networking & infrastructure') && all('Cybersecurity') && all('Development tools'));
    }
    check('Skills: no percentages, scores, years of experience or certifications', !/\d+\s*%|\byears?\b|certif|\/\s*10\b|expert/i.test(prof_.skillsText));
    const expected = SNAP.projects.length + (liveGithub ? 1 : 0);
    check(`Projects: ${prof_.repos.length} GitHub repositories listed (expected ${expected})${liveGithub ? ', including the new one from the live API' : ''}`, prof_.repos.length === expected && (!liveGithub || prof_.repos.includes('e2e-new-repo')));
    check('Projects: repositories without a description and excluded ones are not listed', !prof_.repos.includes('e2e-no-description') && !prof_.repos.includes('abdallahi.cheikh') && !prof_.repos.includes('AB-060'));
    check('Projects: Digital Twin is not in the listing', !/digital twin/i.test(prof_.projectsText));
    check('Projects: every card links to its github.com/AB-060 repository', prof_.links.every((l, k) => l === `https://github.com/AB-060/${prof_.repos[k]}`));
    check(`Projects: section title is "Projects" (${prof_.projectsTitle})`, prof_.projectsTitle === 'Projects' && !/github projects/i.test(prof_.pageText));
    check('Removed texts absent: technology footer, GitHub status line, github.com/AB-060 ↗', !/Three\.js · React Three Fiber/.test(prof_.pageText) && !/Live from GitHub|repositories ·|· \d+ repositories/i.test(prof_.pageText) && !/github\.com\/AB-060 ↗/.test(prof_.pageText));
    check('Contact: no form, fields or SEND MESSAGE button', prof_.forms === 0 && !prof_.sendButton);
    {
      const want = [
        ['github', 'GitHub', 'AB-060', 'https://github.com/AB-060'],
        ['instagram', 'Instagram', 'abdallahi.sidina', 'https://www.instagram.com/abdallahi.sidina/'],
        ['whatsapp', 'WhatsApp', '+22248115983', 'https://wa.me/22248115983'],
      ];
      const ok = prof_.socials.length === 3 && want.every(([id, name, handle, href], k) => {
        const s = prof_.socials[k];
        return s && s.platform === id && s.text.includes(name) && s.text.includes(handle) && s.href === href && s.svg;
      });
      check('Contact: GitHub, Instagram and WhatsApp cards with icon, platform name, handle and URL', ok);
      check('Contact: each card opens in a new tab with rel="noopener noreferrer"', prof_.socials.length === 3 && prof_.socials.every((s) => s.target === '_blank' && /\bnoopener\b/.test(s.rel) && /\bnoreferrer\b/.test(s.rel)));
    }
  }

  if (prof.still) {
    report.runs.push(run);
    await ctx.close();
    console.log(`[${prof.name}] load ${run.loadMs} ms`);
    for (const c of run.checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'} ${c.name}`);
    for (const m of [...run.console, ...run.pageErrors, ...run.failedRequests]) console.log('  !', m);
    continue;
  }
  // animation, smoke and architecture evidence
  // the gesture repeats every 16-21 s; a short scroll can fall between two drags, so give the
  // avatar up to one more full interval (25 s) to start the missing ones
  {
    const need = prof.name === 'desktop' || prof.name === 'reduced' ? 1 : 2;
    for (let k = 0; k < 50 && (await page.evaluate(() => window.__drags)) < need; k++) await sleep(500);
  }
  const ev = await page.evaluate(async () => {
    const e = window.__exp, a = e.avatar, S = window.__start;
    clearInterval(window.__sampler);
    const t0 = a.mixer.time, em0 = e.smoke.state.emitted;
    await new Promise((r) => setTimeout(r, 1500));
    return {
      idle: a.actions.Idle?.isRunning() || a.actions.SmokeGesture?.isRunning(), // he may be mid-drag
      dt: a.mixer.time - t0,
      emittedDelta: e.smoke.state.emitted - em0,
      alive: e.smoke.state.alive,
      smokeMin: window.__smokeMin,
      samples: window.__samples,
      binMin: window.__binMin,
      drags: window.__drags,
      same: {
        scene: S.scene === e.three.scene, renderer: S.gl === e.three.gl, mixer: S.mixer === a.mixer,
        avatar: S.avatarScene === a.scene, binaryField: S.binary === e.binary.mesh, smoke: S.smoke === e.smoke.points,
      },
      mixerForward: a.mixer.time > S.mixerTime,
      binTimeForward: e.binary.material.uniforms.uTime.value > S.binTime,
      ribbonHidden: !a.scene.getObjectByName('Smoke')?.visible,
      c0: S.census, cMid: window.__mid, c1: e.census(),
    };
  });
  const c = ev.c1;
  run.architecture = { glbRequests, ...ev };
  check(`Idle (or the smoking gesture) playing (mixer +${ev.dt.toFixed(2)} s)`, ev.idle && ev.dt > 1);
  check(`particle smoke emitting (${ev.emittedDelta} new particles in 1.5 s, ${ev.alive} alive)`, ev.emittedDelta >= 20 && ev.alive >= 20);
  check(`smoke never disappeared during the journey (min ${ev.smokeMin} live particles over ${ev.samples} samples)`, ev.smokeMin >= 15 && ev.samples > 50);
  const minDrags = prof.name === 'desktop' || prof.name === 'reduced' ? 1 : 2;
  check(`kept smoking during the journey (${ev.drags} drags started while scrolling)`, ev.drags >= minDrags);
  check(`binary field present in every frame of the journey (min presence ${ev.binMin.toFixed(2)})`, ev.binMin >= 0.5);
  if (prof.name !== 'reduced') check('binary field kept moving (clock never reset)', ev.binTimeForward);
  check(`GLB requested once (${glbRequests} request)`, glbRequests === 1);
  check(`exactly one avatar: ${c.avatarSkeletons} skeleton, ${c.named.Cigarette} cigarette, ${c.named.EmberTip} ember, ${c.named.head} head, ${c.canvases} canvas`, c.avatarSkeletons === 1 && c.named.Cigarette === 1 && c.named.EmberTip === 1 && c.named.head === 1 && c.named.CigaretteSmoke === 1 && c.canvases === 1);
  check(`same scene, renderer, mixer, avatar, binary field and smoke objects from start to end (${Object.entries(ev.same).filter(([, v]) => !v).map(([k]) => k).join(', ') || 'all identical'})`, Object.values(ev.same).every(Boolean));
  check('animation mixer never reset (time only moved forward)', ev.mixerForward);
  check(`nothing recreated while scrolling back (geometries ${ev.cMid.geometries}→${c.geometries}, textures ${ev.cMid.textures}→${c.textures})`, c.geometries === ev.cMid.geometries && c.textures === ev.cMid.textures);
  check('GLB smoke ribbon replaced by the particle system', ev.ribbonHidden);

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
const links = [
  ...new Set([
    ...[...src.matchAll(/https:\/\/[^'"\s]+/g)].map((m) => m[0]),
    ...SNAP.projects.flatMap((p) => [p.url, p.homepage].filter(Boolean)),
  ]),
];
report.links = [];
for (const l of links) {
  let status;
  for (let attempt = 0; attempt < 2 && status !== 200; attempt++) { // one retry on a network blip
    try {
      const r = await fetch(l, { method: 'GET', redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' } });
      status = r.status;
    } catch (e) {
      status = String(e);
    }
  }
  report.links.push({ url: l, status });
}
for (const l of report.links) console.log(`  link ${l.status} ${l.url}`);
fs.writeFileSync('docs/testing/e2e-report.json', JSON.stringify(report, null, 2));
const failed = report.runs.flatMap((r) => r.checks.filter((c) => !c.ok)).length + report.links.filter((l) => l.status !== 200).length;
console.log(failed ? `${failed} problem(s)` : 'ALL CHECKS PASSED');
process.exit(failed ? 1 : 0);
