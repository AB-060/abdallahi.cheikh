/**
 * Serverless adapter (Vercel Functions, Node.js runtime, Web-standard handlers).
 * The logic lives in server/contact.ts.
 */
import { handleContact, MAX_BODY_BYTES } from '../server/contact.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });

export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY_BYTES) return json(413, { ok: false, error: 'bad_request' });
  const body = await request.text();
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
  const result = await handleContact(
    { method: 'POST', body, ip, contentType: request.headers.get('content-type') || '' },
    process.env,
  );
  return json(result.status, result.body);
}

export function GET(): Response {
  return json(405, { ok: false, error: 'bad_request' });
}
