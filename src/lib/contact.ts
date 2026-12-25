/**
 * Contact form rules, shared by the browser (instant feedback) and the server (the real gate).
 * Pure functions only: no DOM, no Node APIs, so both sides import the same file.
 */

export const LIMITS = {
  email: 254, // RFC 5321 path limit
  emailLocal: 64,
  subject: 150,
  descriptionMin: 10,
  description: 5000,
} as const;

export interface ContactInput {
  email: string;
  subject: string;
  description: string;
}

export type ContactField = keyof ContactInput;
export type ContactErrors = Partial<Record<ContactField, string>>;

// Control characters (CR and LF included) are what header injection needs: never allowed in
// single-line fields.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
// Same, but the message body may contain line breaks and tabs.
// eslint-disable-next-line no-control-regex
const CONTROL_BODY = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/**
 * A deliberately strict, practical address check (dot-atom local part, hostname labels, letter
 * TLD). Rejects quoted local parts, comments, IP literals and display names: none of them are
 * needed for a reply address, and all of them have been used to confuse mail parsers.
 */
const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const TLD = /^[A-Za-z]{2,63}$/;

export function isValidEmail(value: string): boolean {
  if (value.length === 0 || value.length > LIMITS.email || CONTROL.test(value)) return false;
  const at = value.lastIndexOf('@');
  if (at <= 0 || at !== value.indexOf('@')) return false; // exactly one @, not first
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (local.length > LIMITS.emailLocal || !LOCAL.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2 || domain.length > 253) return false;
  if (!labels.every((l) => LABEL.test(l))) return false;
  return TLD.test(labels[labels.length - 1]);
}

/** Trim, collapse runs of spaces in single-line fields, normalise line endings in the body. */
export function normalize(raw: Partial<Record<ContactField, unknown>>): ContactInput {
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    email: str(raw.email).trim(),
    subject: str(raw.subject).trim().replace(/[ \t]+/g, ' '),
    description: str(raw.description).replace(/\r\n?/g, '\n').trim(),
  };
}

export function validate(input: ContactInput): ContactErrors {
  const e: ContactErrors = {};

  if (!input.email) e.email = 'Please enter your email address.';
  else if (input.email.length > LIMITS.email) e.email = `The email address is too long (max ${LIMITS.email} characters).`;
  else if (!isValidEmail(input.email)) e.email = 'Please enter a valid email address, like name@example.com.';

  if (!input.subject) e.subject = 'Please add a subject.';
  else if (input.subject.length > LIMITS.subject) e.subject = `The subject is too long (max ${LIMITS.subject} characters).`;
  else if (CONTROL.test(input.subject)) e.subject = 'The subject contains characters that are not allowed.';

  if (!input.description) e.description = 'Please write a message.';
  else if (input.description.length < LIMITS.descriptionMin)
    e.description = `The message is too short (at least ${LIMITS.descriptionMin} characters).`;
  else if (input.description.length > LIMITS.description)
    e.description = `The message is too long (max ${LIMITS.description} characters).`;
  else if (CONTROL_BODY.test(input.description)) e.description = 'The message contains characters that are not allowed.';

  return e;
}

/** What the server answers. `ok` is only true once the email provider accepted the message. */
export type ContactResponse =
  | { ok: true }
  | { ok: false; error: 'validation'; fields: ContactErrors }
  | { ok: false; error: 'rate_limited' | 'not_configured' | 'delivery_failed' | 'bad_request' | 'spam' };
