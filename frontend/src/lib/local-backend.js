import { handle } from "@backend/app";
import { configure } from "@backend/config";
import { BrowserStore } from "@backend/db/browser-store";
import { MemoryStore } from "@backend/db/memory-store";
import { useStore as setStore } from "@backend/db/store";
import { addStarterLists } from "@backend/lib/starter-lists";
import { buildSample } from "@backend/sample/sample-data";

/**
 * Local use without a server: the same backend code as on AWS runs here, inside the browser, and keeps
 * its table in the browser's storage. Nothing leaves the computer. Not part of the production build.
 */
const store = new BrowserStore();
const SESSION = "ssi-mudra-local-session";
let ready = null;

function start() {
  ready ??= (async () => {
    configure({ sessionSecret: "browser-only, not a real secret: 0123456789", allowedOrigins: [], release: "browser" });
    if (await store.isEmpty()) await store.replaceAll(await buildSample());
    setStore(store);
  })().catch((err) => { ready = null; throw err; });
  return ready;
}

export async function localRequest(method, path, body) {
  await start();
  const url = new URL(path, location.origin);
  // The session belongs to this tab, so an administrator and an employee can be tried side by side.
  const session = sessionStorage.getItem(SESSION);
  const result = (await handle({
    rawPath: url.pathname,
    queryStringParameters: Object.fromEntries(url.searchParams),
    headers: {},
    cookies: session ? [session] : [],
    body: body === undefined ? undefined : JSON.stringify(body),
    isBase64Encoded: false,
    requestContext: { http: { method, path: url.pathname } },
  }));
  for (const cookie of result.cookies ?? []) {
    const pair = cookie.split(";")[0];
    if (pair.endsWith("=")) sessionStorage.removeItem(SESSION);
    else sessionStorage.setItem(SESSION, pair);
  }
  return { status: result.statusCode, data: JSON.parse(result.body) };
}

/** Starts over: with the sample data, or with only the sample administrator and the lists. */
export async function resetLocalData(kind) {
  await start();
  let rows = await buildSample();
  if (kind === "empty") {
    const memory = new MemoryStore();
    setStore(memory);
    await addStarterLists();
    rows = [...rows.filter((row) => row.PK === "USER#admin").map((row) => ({ ...row, lastLoginAt: undefined })), ...memory.items.values()];
  }
  await store.replaceAll(rows);
  setStore(store);
  sessionStorage.removeItem(SESSION);
}

const MARK = "ssi-mudra-backup";

export async function takeBackup() {
  await start();
  return new Blob([JSON.stringify({ app: MARK, savedAt: new Date().toISOString(), rows: await store.all() })], { type: "application/json" });
}

/** Checks a backup file before anything is replaced. */
export function readBackup(text) {
  let file = null;
  try { file = JSON.parse(text); } catch { /* not JSON: refused below */ }
  if (file?.app !== MARK || !Array.isArray(file.rows) || Number.isNaN(Date.parse(file.savedAt ?? ""))) throw new Error("This is not a backup file of this application.");
  const { rows } = file;
  if (!rows.every((row) => typeof row?.PK === "string" && typeof row.SK === "string")) throw new Error("This backup file is damaged.");
  if (!rows.some((row) => row.PK.startsWith("USER#") && row.role === "admin" && row.isActive)) throw new Error("This backup has no administrator, so nobody could log in.");
  return file;
}

export async function restoreBackup({ rows }) {
  await start();
  await store.replaceAll(rows);
  sessionStorage.removeItem(SESSION);
}
