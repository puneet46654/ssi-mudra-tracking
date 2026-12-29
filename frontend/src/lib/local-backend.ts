import { handle } from "@backend/app";
import { configure } from "@backend/config";
import { BrowserStore } from "@backend/db/browser-store";
import { MemoryStore } from "@backend/db/memory-store";
import { useStore as setStore, type Item } from "@backend/db/store";
import { addStarterLists } from "@backend/lib/starter-lists";
import { buildSample } from "@backend/sample/sample-data";

/**
 * Local use without a server: the same backend code as on AWS runs here, inside the browser, and keeps
 * its table in the browser's storage. Nothing leaves the computer. Not part of the production build.
 */
const store = new BrowserStore();
const SESSION = "ssi-mudra-local-session";
let ready: Promise<void> | null = null;

function start(): Promise<void> {
  ready ??= (async () => {
    configure({ sessionSecret: "browser-only, not a real secret: 0123456789", allowedOrigins: [], release: "browser" });
    if (await store.isEmpty()) await store.replaceAll(await buildSample());
    setStore(store);
  })().catch((err) => { ready = null; throw err; });
  return ready;
}

export async function localRequest(method: string, path: string, body?: unknown) {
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
  } as unknown as Parameters<typeof handle>[0])) as { statusCode: number; body: string; cookies?: string[] };
  for (const cookie of result.cookies ?? []) {
    const pair = cookie.split(";")[0];
    if (pair.endsWith("=")) sessionStorage.removeItem(SESSION);
    else sessionStorage.setItem(SESSION, pair);
  }
  return { status: result.statusCode, data: JSON.parse(result.body) as Record<string, unknown> };
}

/** Starts over: with the sample data, or with only the sample administrator and the lists. */
export async function resetLocalData(kind: "sample" | "empty"): Promise<void> {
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
export type Backup = { app: typeof MARK; savedAt: string; rows: Item[] };

export async function takeBackup(): Promise<Blob> {
  await start();
  return new Blob([JSON.stringify({ app: MARK, savedAt: new Date().toISOString(), rows: await store.all() } satisfies Backup)], { type: "application/json" });
}

/** Checks a backup file before anything is replaced. */
export function readBackup(text: string): Backup {
  let file: Partial<Backup> | null = null;
  try { file = JSON.parse(text); } catch { /* not JSON: refused below */ }
  if (file?.app !== MARK || !Array.isArray(file.rows) || Number.isNaN(Date.parse(file.savedAt ?? ""))) throw new Error("This is not a backup file of this application.");
  const { rows } = file as Backup;
  if (!rows.every((row) => typeof row?.PK === "string" && typeof row.SK === "string")) throw new Error("This backup file is damaged.");
  if (!rows.some((row) => row.PK.startsWith("USER#") && row.role === "admin" && row.isActive)) throw new Error("This backup has no administrator, so nobody could log in.");
  return file as Backup;
}

export async function restoreBackup({ rows }: Backup): Promise<void> {
  await start();
  await store.replaceAll(rows);
  sessionStorage.removeItem(SESSION);
}
