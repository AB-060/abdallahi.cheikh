import { defineConfig, loadEnv, type Plugin, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import { handleContact, MAX_BODY_BYTES } from './server/contact.js';

/**
 * Serves POST /api/contact from `npm run dev` and `npm run preview`, with the same handler as the
 * serverless function in api/contact.ts. Server-side variables come from .env (never committed)
 * and are not exposed to the browser bundle (only VITE_* variables are).
 */
function contactApi(env: Record<string, string>): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url || req.url.split('?')[0] !== '/api/contact') return next();
    let body = '';
    let tooBig = false;
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
      if (body.length > MAX_BODY_BYTES) tooBig = true;
    });
    req.on('end', async () => {
      const send = (status: number, payload: unknown) => {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(payload));
      };
      if (tooBig) return send(413, { ok: false, error: 'bad_request' });
      const r = await handleContact(
        { method: req.method || 'GET', body, ip: req.socket.remoteAddress || 'local', contentType: req.headers['content-type'] },
        { ...env, ...process.env },
      );
      send(r.status, r.body);
    });
  };
  return {
    name: 'contact-api',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

// three.js and the scene are code-split by the lazy import in App.tsx
export default defineConfig(({ mode }) => ({
  plugins: [react(), contactApi(loadEnv(mode, process.cwd(), ''))],
  server: { port: 5173, host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1400 },
}));
