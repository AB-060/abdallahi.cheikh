# Contact form and GitHub projects

## Contact form

The Contact section posts to `POST /api/contact`. The browser checks the fields first for instant feedback; the server checks them again and is the only part that sends email.

| Piece | File |
|---|---|
| Field rules, shared by browser and server | `src/lib/contact.ts` |
| Form (states, messages, double-submit guard) | `src/ui/ContactForm.tsx` |
| Endpoint logic | `server/contact.ts` |
| Serverless adapter (Vercel Functions, Node.js) | `api/contact.ts` |
| Same endpoint in `npm run dev` / `npm run preview` | `vite.config.ts` (`contactApi` plugin) |
| Tests (server, SMTP delivery, browser) | `tools/test-contact.mjs`, `tools/smtp-sink.mjs` |

### What the server guarantees

- **Fixed recipient.** The message goes only to `CONTACT_TO_EMAIL`, read from the server environment. The request body is reduced to `email`, `subject` and `description`; any `to`, `cc`, `bcc` or header field sent by a visitor is ignored. If `CONTACT_TO_EMAIL` is missing, nothing is sent (no fallback address).
- **Reply-To.** The visitor's address is used only as `Reply-To`, after validation. `From` is your configured sender.
- **Email:**
  - `To`: `CONTACT_TO_EMAIL`.
  - `Subject`: the visitor's subject.
  - Body: visitor email, subject, submission date (UTC) and the message.
- **Validation (both sides):**
  - Email: required, valid syntax, 254 characters at most.
  - Subject: required, 150 characters at most, no control characters.
  - Message: at least 10 non-blank characters and 5,000 at most. A whitespace-only message is refused.
  - Every value is trimmed.
- **Header injection.** Line breaks and other control characters are refused in the email and subject. nodemailer encodes the headers in any case.
- **Spam and abuse:**
  - A hidden honeypot field.
  - A form filled in under 2.5 s is refused.
  - At most 5 messages per IP address per 15 minutes, and 60 per hour in total. These limits are kept in memory, so on a serverless host each warm instance keeps its own count: a brake, not a hard quota.
  - Request bodies are limited to 16 KB.
- **Honest feedback.** The form shows "MESSAGE SENT SUCCESSFULLY" only when the server answers `200 {"ok":true}`. The server sends that only after the provider accepted the message. Every other outcome shows "MESSAGE COULD NOT BE SENT":
  - not configured (503);
  - provider error (502);
  - rate limited (429);
  - network failure.
- **Logs.** The server logs only the outcome, the provider and the names of missing variables, never the visitor's address, the subject or the message.
- **Secrets.** SMTP password and Resend key are read from environment variables on the server. Only `VITE_*` variables can reach the browser bundle, and none are used.

### Setting it up (what is still missing)

Email delivery is implemented and tested end to end against a local test SMTP server. **No real email has been sent yet**, because no provider credentials are configured. To make it work, choose one provider and set these variables.

Set them locally in `.env` (git-ignored; a copy with the recipient already filled in exists on the development machine). In production, set them in the host's environment settings. `.env.example` documents each one.

**Option A — SMTP (for example a mailbox hosted by Google Workspace or Gmail):**

```
CONTACT_TO_EMAIL=<recipient address>
CONTACT_FROM_EMAIL=<the SMTP account's address>
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=<the SMTP account's address>
SMTP_PASS=<an App Password: Google Account → Security → 2-Step Verification → App passwords>
```

**Option B — Resend (free tier):**

1. Create an account at resend.com and an API key.
2. Set the variables:

   ```
   EMAIL_PROVIDER=resend
   RESEND_API_KEY=<key>
   CONTACT_FROM_EMAIL=<address on a domain verified in Resend>
   ```

   Without a verified domain, Resend only accepts `onboarding@resend.dev` as sender and delivers only to the email address of the Resend account itself.

**Hosting.** The site is a static Vite build plus one serverless function.

- **Vercel** (as used by the other projects on this GitHub account): import the repository. Vercel detects Vite and turns `api/contact.ts` into a function. Then add the variables under *Settings → Environment Variables* and redeploy.
- **Other static hosts (GitHub Pages and similar):** these cannot run the endpoint, so the form will show the failure message.

**Checking it:** after configuring, run `npm run dev`, send yourself a message from the Contact section, and check the inbox and the Reply-To.

### Tests

`npm run test:contact` starts its own dev server (port 5181) and a local SMTP test server (port 2526). It sends nothing outside the machine and checks:

- validation and malformed requests;
- the spam traps;
- the exact recipient, Reply-To, Subject and body of the message received over SMTP;
- that injected `to`, `cc` and `bcc` fields are ignored;
- rate limiting;
- provider rejection, an unreachable server and missing configuration;
- the form in desktop and mobile browsers: error messages, loading state, no double submit, success and failure messages.

## GitHub projects

The Projects section lists the repositories of github.com/AB-060.

- **Rule:** every repository owned by the account is listed if it is not a fork and has a non-empty description. Excluded: `AB-060` (profile README) and `abdallahi.cheikh` (this website and its 3D digital twin; its files and repository are untouched).
- **Snapshot:** `npm run sync:github` writes `src/content/github-projects.json` from the public API, with no token needed. Repositories without a description are written to `withoutDescription` for review and are not shown.
- **Live refresh:** in the browser, `src/lib/github.ts` asks the public API once per session (cached 30 minutes). New described repositories appear, edited descriptions update, and deleted ones disappear. If GitHub is slow or down, the saved snapshot stays and the page says so.
- **Main language:** GitHub labels Flutter apps by their generated desktop runners (C++, CMake). When a repository has a `pubspec.yaml`, the card shows Dart; the GitHub label is kept in the tooltip.
- **Technologies:** taken from each repository's README, file tree or topics (`profile.github.tech`).
- **Descriptions:** GitHub's own descriptions are shown word for word, including the French ones. Markdown bold markers are removed. Descriptions cut off at GitHub's 350-character limit end with "…".
- **Links:** a "Live site" link appears only when the repository's GitHub homepage is a deployment (`*.vercel.app` and similar); other homepages are shown as "Homepage".
- **Images:** none of the repositories has screenshots in its README, so the cards have no preview images rather than invented ones.
- **Not on GitHub:** Eindak, a team project with a private repository, is shown last as a dashed card marked "Team repository (private)", without a link.
