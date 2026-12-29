/**
 * Local API on http://localhost:4000 with the same code as on AWS and an in-memory table holding the
 * sample data (reset on every start). Not needed for normal local use: `npm run dev` in frontend/ keeps
 * its data in the browser. Use it to try the site against a real API with one shared table:
 *
 *   cd backend  && npm run dev
 *   cd frontend && npm run dev:api
 */
import { createServer } from 'node:http';
import { handle } from '../src/app.js';
import { configure } from '../src/config.js';
import { MemoryStore } from '../src/db/memory-store.js';
import { useStore } from '../src/db/store.js';
import { buildSample } from '../src/sample/sample-data.js';

const PORT = Number(process.env.PORT || 4000);
configure({
  sessionSecret: 'local-only-session-secret-0123456789abcdef',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://localhost:3002').split(','),
  release: 'local',
});
const store = new MemoryStore();
for (const row of await buildSample()) store.items.set(`${row.PK}|${row.SK}`, row);
useStore(store);

createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const result = await handle({
    rawPath: url.pathname, queryStringParameters: Object.fromEntries(url.searchParams),
    headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v ?? '')])),
    body: chunks.length ? Buffer.concat(chunks).toString('base64') : undefined, isBase64Encoded: true,
    requestContext: { http: { method: req.method || 'GET', path: url.pathname } },
  });
  const out = result;
  res.writeHead(out.statusCode ?? 200, { ...out.headers, ...(out.cookies ? { 'set-cookie': out.cookies } : {}) });
  res.end(out.body);
}).listen(PORT, 'localhost', () => console.log(`Local API on http://localhost:${PORT}, sample data in memory. Sample logins: src/sample/sample-data.js`));
