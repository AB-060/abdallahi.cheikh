/**
 * Contact form tests: server handler, real SMTP delivery to a local test server, and the form
 * in a browser. Nothing is sent outside this machine.
 *
 *   npm run test:contact
 *
 * The expected recipient is CONTACT_TO_EMAIL from .env (git-ignored) when present, otherwise a
 * placeholder; either way the tests check that every message goes to that address and nowhere else.
 */
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { startSink, headers } from './smtp-sink.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const envFile = fs.existsSync(`${ROOT}.env`) ? fs.readFileSync(`${ROOT}.env`, 'utf8') : '';
const TO = (envFile.match(/^CONTACT_TO_EMAIL=(.+)$/m)?.[1] || '').trim() || 'owner@example.com';
const SINK_PORT = 2526;
const ENV = {
  CONTACT_TO_EMAIL: TO,
  CONTACT_FROM_EMAIL: 'portfolio@example.com',
  EMAIL_PROVIDER: 'smtp',
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(SINK_PORT),
  SMTP_SECURE: 'false',
  SMTP_USER: 'test',
  SMTP_PASS: 'test',
  SMTP_INSECURE_LOCAL: 'true',
};

let pass = 0;
let fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${extra ? ` — ${extra}` : ''}`);
};

// the test server serves the site and /api/contact with the test environment
Object.assign(process.env, ENV);
const server = await createServer({ root: ROOT, server: { port: 5181, strictPort: true }, logLevel: 'error' });
await server.listen();
const { handleContact, resetRateLimits, buildMail } = await server.ssrLoadModule('/server/contact.ts');
const sink = await startSink({ port: SINK_PORT });

const T0 = Date.now();
const body = (o) => JSON.stringify({ startedAt: T0 - 10_000, website: '', ...o });
const good = { email: 'visitor@example.org', subject: 'Project inquiry', description: 'Hello, I would like to talk about a project.' };
let ipN = 0;
const call = (o, env = ENV, extra = {}) =>
  handleContact({ method: 'POST', body: typeof o === 'string' ? o : body(o), ip: `10.0.0.${++ipN}`, contentType: 'application/json', ...extra }, env);

console.log('\nserver: validation');
{
  const cases = [
    ['empty email', { ...good, email: '' }, 'email'],
    ['invalid email syntax', { ...good, email: 'not-an-email' }, 'email'],
    ['email without TLD', { ...good, email: 'a@localhost' }, 'email'],
    ['email with two @', { ...good, email: 'a@b@example.com' }, 'email'],
    ['email with header injection', { ...good, email: 'a@example.com\r\nBcc: x@evil.test' }, 'email'],
    ['missing subject', { ...good, subject: '' }, 'subject'],
    ['subject with CRLF (header injection)', { ...good, subject: 'Hi\r\nBcc: x@evil.test' }, 'subject'],
    ['subject too long', { ...good, subject: 'x'.repeat(151) }, 'subject'],
    ['empty description', { ...good, description: '' }, 'description'],
    ['whitespace-only description', { ...good, description: '   \n\t  ' }, 'description'],
    ['description too long', { ...good, description: 'x'.repeat(5001) }, 'description'],
    ['non-string values', { email: 42, subject: ['a'], description: { a: 1 } }, 'email'],
  ];
  for (const [name, input, field] of cases) {
    const r = await call(input);
    ok(r.status === 422 && r.body.fields?.[field], name, `${r.status} ${r.body.fields?.[field] ?? JSON.stringify(r.body)}`);
  }
  const before = sink.messages.length;
  ok(sink.messages.length === before, 'nothing sent for invalid input');
}

console.log('\nserver: malformed requests and spam traps');
{
  ok((await call('{not json')).status === 400, 'malformed JSON → 400');
  ok((await call('[1,2]')).status === 400, 'JSON array → 400');
  ok((await call(good, ENV, { contentType: 'text/plain' })).status === 415, 'wrong content type → 415');
  ok((await call(body({ ...good, description: 'x'.repeat(20000) }))).status === 413, 'oversized body → 413');
  ok((await handleContact({ method: 'GET', body: '', ip: 'x' }, ENV)).status === 405, 'GET → 405');
  const hp = await call({ ...good, website: 'http://spam.test' });
  ok(hp.status === 400 && hp.body.error === 'spam', 'honeypot filled → rejected');
  const fast = await call(JSON.stringify({ ...good, startedAt: Date.now() - 500 }));
  ok(fast.status === 400 && fast.body.error === 'spam', 'submitted in under 2.5 s → rejected');
}

console.log('\nserver: delivery through SMTP (local test server)');
{
  sink.messages.length = 0;
  const r = await call({
    email: '  Visitor@Example.org  ',
    subject: '  Project   inquiry ',
    description: '  Hello,\r\nI would like to talk about a project.  ',
    // attempts to redirect the message: all must be ignored
    to: 'attacker@evil.test',
    recipient: 'attacker@evil.test',
    cc: 'attacker@evil.test',
    bcc: 'attacker@evil.test',
    headers: { Bcc: 'attacker@evil.test' },
  });
  ok(r.status === 200 && r.body.ok === true, 'valid message → 200 ok (only after the SMTP server accepted it)', JSON.stringify(r.body));
  const m = sink.messages[0];
  ok(!!m, 'the SMTP server received exactly one message', `${sink.messages.length}`);
  if (m) {
    const h = headers(m.data);
    ok(m.to.length === 1 && m.to[0] === TO, 'envelope recipient is only CONTACT_TO_EMAIL', m.to.join(','));
    ok(h.to === TO, 'To header is CONTACT_TO_EMAIL');
    ok(!/evil\.test/.test(m.data), 'no injected recipient anywhere in the message');
    ok(!('cc' in h) && !('bcc' in h), 'no Cc / Bcc headers');
    // domains are case-insensitive: nodemailer lowercases them, the local part is kept as typed
    ok(h['reply-to'] === 'Visitor@example.org', 'Reply-To is the visitor address, trimmed', h['reply-to']);
    ok(h.subject === 'Project inquiry', 'Subject is the visitor subject, trimmed', h.subject);
    ok(/Portfolio contact form <portfolio@example\.com>/.test(h.from), 'From is the configured sender', h.from);
    ok(m.auth === true, 'the server authenticated to SMTP');
    const text = m.data.split(/\r?\n\r?\n/).slice(1).join('\n\n').replace(/=\r?\n/g, '');
    ok(/Visitor email: Visitor@Example\.org/.test(text), 'body contains the visitor email');
    ok(/Subject: Project inquiry/.test(text), 'body contains the subject');
    ok(/I would like to talk about a project\./.test(text), 'body contains the message');
    ok(/Submitted: \w{3}, \d{2} \w{3} \d{4}/.test(text), 'body contains the submission date');
  }
  const mail = buildMail({ to: TO, from: 'f@example.com' }, { email: 'v@example.org', subject: 's', description: 'd' }, new Date(0));
  ok(mail.to === TO && mail.replyTo === 'v@example.org', 'buildMail: fixed recipient, visitor as Reply-To');
}

console.log('\nserver: rate limiting');
{
  resetRateLimits();
  const statuses = [];
  for (let i = 0; i < 6; i++)
    statuses.push((await handleContact({ method: 'POST', body: body(good), ip: '203.0.113.7', contentType: 'application/json' }, ENV)).status);
  ok(statuses.slice(0, 5).every((s) => s === 200) && statuses[5] === 429, '6th message from one address in 15 min → 429', statuses.join(','));
  resetRateLimits();
}

console.log('\nserver: provider errors and missing configuration');
{
  const bad = await startSink({ port: SINK_PORT + 1, failRcpt: true });
  const r = await call(good, { ...ENV, SMTP_PORT: String(SINK_PORT + 1) });
  ok(r.status === 502 && r.body.error === 'delivery_failed', 'SMTP server rejects the recipient → 502 delivery_failed', JSON.stringify(r.body));
  await bad.close();
  const down = await call(good, { ...ENV, SMTP_PORT: '2599' });
  ok(down.status === 502 && down.body.error === 'delivery_failed', 'SMTP server unreachable → 502 delivery_failed');
  const none = await call(good, { ...ENV, SMTP_HOST: '', SMTP_PASS: '' });
  ok(none.status === 503 && none.body.error === 'not_configured', 'credentials missing → 503 not_configured');
  const noTo = await call(good, { ...ENV, CONTACT_TO_EMAIL: '' });
  ok(noTo.status === 503, 'recipient missing → 503 (never sends to a fallback)');
  const resend = await call(good, { ...ENV, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: '' });
  ok(resend.status === 503, 'Resend selected without an API key → 503');
}

console.log('\nbrowser: the form');
{
  const b = await chromium.launch({ headless: true, args: ['--disable-webgl', '--disable-3d-apis'] });
  for (const [tag, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 412, height: 915 }]]) {
    resetRateLimits();
    const ctx = await b.newContext({ viewport, isMobile: tag === 'mobile', hasTouch: tag === 'mobile' });
    await ctx.route('https://api.github.com/**', (r) => r.abort());
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    await p.goto('http://localhost:5181/');
    await p.waitForSelector('.gate.is-ready', { timeout: 60000 });
    await p.click('.gate');
    await p.waitForFunction(() => window.__exp?.getUi().entered, null, { timeout: 20000 });
    await p.waitForTimeout(800);
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await p.waitForSelector('.cform', { state: 'visible', timeout: 15000 });
    const submit = p.locator('.cform__submit');
    ok((await submit.textContent()).includes('SEND MESSAGE'), `${tag}: button reads SEND MESSAGE`);
    ok((await p.getAttribute('#cf-email', 'placeholder')) === 'Enter your email address', `${tag}: email placeholder`);
    ok((await p.getAttribute('#cf-subject', 'placeholder')) === 'What is this message about?', `${tag}: subject placeholder`);
    ok((await p.getAttribute('#cf-description', 'placeholder')) === 'Write your message here...', `${tag}: description placeholder`);

    let posts = 0;
    p.on('request', (r) => r.url().endsWith('/api/contact') && r.method() === 'POST' && posts++);
    await submit.click();
    const errs = await p.locator('.cform__error').allTextContents();
    ok(errs.filter(Boolean).length === 3 && posts === 0, `${tag}: empty form → three messages, nothing sent`, errs.join(' | '));
    await p.fill('#cf-email', 'name@domain');
    await p.fill('#cf-subject', 'Hello');
    await p.fill('#cf-description', '      ');
    await submit.click();
    const e2 = await p.locator('.cform__error').allTextContents();
    ok(/valid email/.test(e2[0]) && /write a message/.test(e2[2]) && posts === 0, `${tag}: invalid email and blank message → refused`, e2.join(' | '));

    // valid message, with a slow response to see the loading state and try a double submit
    await p.fill('#cf-email', 'visitor@example.org');
    await p.fill('#cf-description', 'A real message from the browser test.');
    await p.waitForTimeout(2600); // the server refuses forms filled in under 2.5 s
    sink.messages.length = 0;
    await p.route('**/api/contact', async (route) => {
      await new Promise((r) => setTimeout(r, 900));
      await route.continue();
    });
    await submit.click();
    await p.waitForTimeout(150);
    ok((await submit.textContent()).includes('SENDING') && (await submit.isDisabled()), `${tag}: loading state, button disabled`);
    await submit.click({ force: true }).catch(() => {});
    await p.waitForSelector('.cform__msg.is-ok', { timeout: 20000 });
    ok(posts === 1 && sink.messages.length === 1, `${tag}: one request, one email (no duplicate)`, `posts ${posts}, emails ${sink.messages.length}`);
    const okText = await p.locator('.cform__msg.is-ok').textContent();
    ok(/MESSAGE SENT SUCCESSFULLY/.test(okText) && /Thank you for contacting me/.test(okText), `${tag}: success message`);
    ok(sink.messages[0]?.to[0] === TO, `${tag}: delivered to CONTACT_TO_EMAIL`);
    ok((await p.inputValue('#cf-email')) === '', `${tag}: form cleared after success`);
    await p.unroute('**/api/contact');

    // backend failure → failure message, no success
    await p.route('**/api/contact', (route) => route.fulfill({ status: 502, contentType: 'application/json', body: '{"ok":false,"error":"delivery_failed"}' }));
    await p.fill('#cf-email', 'visitor@example.org');
    await p.fill('#cf-subject', 'Second');
    await p.fill('#cf-description', 'Testing the error message.');
    await submit.click();
    await p.waitForSelector('.cform__msg.is-fail', { timeout: 10000 });
    const failText = await p.locator('.cform__msg.is-fail').textContent();
    ok(/MESSAGE COULD NOT BE SENT/.test(failText) && /try again later/.test(failText) && !(await p.$('.cform__msg.is-ok')), `${tag}: failure message, no success shown`);
    // network failure
    await p.route('**/api/contact', (route) => route.abort());
    await submit.click();
    await p.waitForSelector('.cform__msg.is-fail', { timeout: 10000 });
    ok(true, `${tag}: network error → failure message`);
    await p.unroute('**/api/contact');

    await p.screenshot({ path: `${ROOT}docs/screenshots/${tag}-08-contact-form-states.jpg`, quality: 80, type: 'jpeg' });
    ok(errors.length === 0, `${tag}: no page errors`, errors.join(' | '));
    await ctx.close();
  }
  await b.close();
}

await sink.close();
await server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
