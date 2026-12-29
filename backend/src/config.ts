/** Settings that differ between AWS (handler.ts) and the browser (frontend/src/lib/local-backend.ts). */
export type Config = {
  /** Signs session cookies; at least 32 characters. */
  sessionSecret: string;
  /** Sites allowed to send changes. Empty means same-origin only. */
  allowedOrigins: string[];
  release: string;
};

let current: Config | null = null;

export function configure(config: Config): void {
  // A guessable key would let anyone forge a session, so refuse to run without one.
  if (config.sessionSecret.length < 32) throw new Error('SESSION_SECRET is missing or shorter than 32 characters.');
  current = config;
}

export function config(): Config {
  if (!current) throw new Error('configure() has not been called.');
  return current;
}

/** The current time. The sample data and the tests move it. */
export const clock = { now: (): number => Date.now() };
export const nowIso = (): string => new Date(clock.now()).toISOString();
