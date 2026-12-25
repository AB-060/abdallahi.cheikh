/**
 * Contact form endpoint, framework-agnostic. `api/contact.ts` (serverless) and the Vite dev /
 * preview middleware (vite.config.ts) are thin adapters around `handleContact`.
 *
 * Security model:
 * - The recipient is read from the server environment only (CONTACT_TO_EMAIL). Nothing in the
 *   request can change it: the request body is reduced to email / subject / description.
 * - The visitor's address is only ever used as Reply-To, after strict validation.
 * - Single-line fields reject every control character (CR/LF included): no header injection.
 * - Secrets (SMTP password, Resend API key) live in environment variables, never in the bundle.
 * - Honeypot field + minimum fill time + per-IP and global rate limits against spam.
 * - Logs never contain the message, the subject or the visitor's address.
 */
import nodemailer from 'nodemailer';
import { normalize, validate, isValidEmail, type ContactResponse } from '../src/lib/contact.js';

export interface ContactRequest {
  method: string;
  /** raw request body (JSON) */
  body: string;
  ip: string;
  contentType?: string;
}

export interface ContactResult {
  status: number;
  body: ContactResponse;
}

export type Env = Record<string, string | undefined>;

export const MAX_BODY_BYTES = 16 * 1024;
const MIN_FILL_MS = 2500;

// ------------------------------------------------------------------ rate limiting
// In-memory sliding windows. On a serverless platform each warm instance keeps its own window,
// so this is a best-effort brake, not a hard quota; it still stops naive floods and double posts.
const PER_IP = { max: 5, windowMs: 15 * 60_000 };
const GLOBAL = { max: 60, windowMs: 60 * 60_000 };
const hits = new Map<string, number[]>();
const globalHits: number[] = [];

function allow(ip: string, now: number): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < PER_IP.windowMs);
  while (globalHits.length && now - globalHits[0] >= GLOBAL.windowMs) globalHits.shift();
  if (recent.length >= PER_IP.max || globalHits.length >= GLOBAL.max) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  globalHits.push(now);
  if (hits.size > 5000) hits.clear(); // bound memory
  return true;
}

/** test helper */
export function resetRateLimits() {
  hits.clear();
  globalHits.length = 0;
}

// ------------------------------------------------------------------ configuration
type Provider = 'smtp' | 'resend';
interface Config {
  provider: Provider;
  to: string;
  from: string;
  env: Env;
}

/** Returns the config, or the list of missing variable names (names only, never values). */
export function readConfig(env: Env): Config | { missing: string[] } {
  const provider = (env.EMAIL_PROVIDER || 'smtp').toLowerCase() as Provider;
  const missing: string[] = [];
  if (!env.CONTACT_TO_EMAIL || !isValidEmail(env.CONTACT_TO_EMAIL)) missing.push('CONTACT_TO_EMAIL');
  if (!env.CONTACT_FROM_EMAIL || !isValidEmail(env.CONTACT_FROM_EMAIL)) missing.push('CONTACT_FROM_EMAIL');
  if (provider === 'smtp') {
    for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS']) if (!env[k]) missing.push(k);
  } else if (provider === 'resend') {
    if (!env.RESEND_API_KEY) missing.push('RESEND_API_KEY');
  } else missing.push('EMAIL_PROVIDER (smtp or resend)');
  if (missing.length) return { missing };
  return { provider, to: env.CONTACT_TO_EMAIL!, from: env.CONTACT_FROM_EMAIL!, env };
}

// ------------------------------------------------------------------ message
export interface OutgoingMail {
  to: string;
  from: string;
  replyTo: string;
  subject: string;
  text: string;
}

export function buildMail(cfg: Pick<Config, 'to' | 'from'>, v: { email: string; subject: string; description: string }, date: Date): OutgoingMail {
  const text = [
    'New message from the portfolio contact form',
    '',
    `Visitor email: ${v.email}`,
    `Subject: ${v.subject}`,
    `Submitted: ${date.toUTCString()}`,
    '',
    'Message:',
    v.description,
    '',
  ].join('\n');
  return { to: cfg.to, from: `Portfolio contact form <${cfg.from}>`, replyTo: v.email, subject: v.subject, text };
}

async function deliver(cfg: Config, mail: OutgoingMail): Promise<void> {
  if (cfg.provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: mail.from, to: [mail.to], reply_to: mail.replyTo, subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`resend responded ${res.status}`);
    return;
  }
  const port = Number(cfg.env.SMTP_PORT);
  const transport = nodemailer.createTransport({
    host: cfg.env.SMTP_HOST,
    port,
    secure: cfg.env.SMTP_SECURE ? cfg.env.SMTP_SECURE === 'true' : port === 465,
    auth: { user: cfg.env.SMTP_USER, pass: cfg.env.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    // a local test server (tools/smtp-sink.mjs) has no certificate
    ...(cfg.env.SMTP_INSECURE_LOCAL === 'true' && /^(localhost|127\.0\.0\.1)$/.test(cfg.env.SMTP_HOST || '')
      ? { ignoreTLS: true, tls: { rejectUnauthorized: false } }
      : {}),
  });
  const info = await transport.sendMail({
    ...mail,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  // the provider must have accepted our one recipient
  if (!info.accepted || !info.accepted.map(String).includes(mail.to)) throw new Error('recipient not accepted');
}

// ------------------------------------------------------------------ handler
export async function handleContact(req: ContactRequest, env: Env, now = Date.now()): Promise<ContactResult> {
  if (req.method !== 'POST') return { status: 405, body: { ok: false, error: 'bad_request' } };
  if (req.contentType && !req.contentType.toLowerCase().startsWith('application/json'))
    return { status: 415, body: { ok: false, error: 'bad_request' } };
  if (req.body.length > MAX_BODY_BYTES) return { status: 413, body: { ok: false, error: 'bad_request' } };

  let raw: Record<string, unknown>;
  try {
    const parsed = JSON.parse(req.body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    raw = parsed;
  } catch {
    return { status: 400, body: { ok: false, error: 'bad_request' } };
  }

  // spam traps: a hidden field humans never fill, and a minimum time on the form
  const started = Number(raw.startedAt);
  if ((typeof raw.website === 'string' && raw.website.trim() !== '') || !Number.isFinite(started) || now - started < MIN_FILL_MS)
    return { status: 400, body: { ok: false, error: 'spam' } };

  if (!allow(req.ip || 'unknown', now)) return { status: 429, body: { ok: false, error: 'rate_limited' } };

  // only these three fields are read; anything else in the body (a "to", headers…) is ignored
  const input = normalize({ email: raw.email, subject: raw.subject, description: raw.description });
  const fields = validate(input);
  if (Object.keys(fields).length) return { status: 422, body: { ok: false, error: 'validation', fields } };

  const cfg = readConfig(env);
  if ('missing' in cfg) {
    console.warn(`[contact] email delivery is not configured; missing: ${cfg.missing.join(', ')}`);
    return { status: 503, body: { ok: false, error: 'not_configured' } };
  }

  try {
    await deliver(cfg, buildMail(cfg, input, new Date(now)));
  } catch (err) {
    console.error(`[contact] delivery failed via ${cfg.provider}: ${err instanceof Error ? err.message : 'unknown error'}`);
    return { status: 502, body: { ok: false, error: 'delivery_failed' } };
  }
  console.info(`[contact] message delivered via ${cfg.provider}`);
  return { status: 200, body: { ok: true } };
}
