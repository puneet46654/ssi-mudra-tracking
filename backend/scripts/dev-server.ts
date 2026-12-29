/**
 * Local API on http://localhost:4000 with the same code as on AWS and an in-memory table holding the
 * sample data (reset on every start). Not needed for normal local use: `npm run dev` in frontend/ keeps
 * its data in the browser. Use it to try the site against a real API with one shared table:
 *
 *   cd backend  && npm run dev
 *   cd frontend && npm run dev:api
 */
import { createServer } from 'node:http';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handle } from '../src/app';
import { configure } from '../src/config';
import { MemoryStore } from '../src/db/memory-store';
import { useStore } from '../src/db/store';
import { buildSample } from '../src/sample/sample-data';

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
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const result = await handle({
    rawPath: url.pathname, queryStringParameters: Object.fromEntries(url.searchParams),
    headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, String(v ?? '')])),
    body: chunks.length ? Buffer.concat(chunks).toString('base64') : undefined, isBase64Encoded: true,
    requestContext: { http: { method: req.method || 'GET', path: url.pathname } },
  } as unknown as APIGatewayProxyEventV2);
  const out = result as { statusCode?: number; headers?: Record<string, string>; cookies?: string[]; body?: string };
  res.writeHead(out.statusCode ?? 200, { ...out.headers, ...(out.cookies ? { 'set-cookie': out.cookies } : {}) });
  res.end(out.body);
}).listen(PORT, 'localhost', () => console.log(`Local API on http://localhost:${PORT}, sample data in memory. Sample logins: src/sample/sample-data.ts`));
