/**
 * Settings that differ between AWS (handler.js) and the browser (frontend/src/lib/local-backend.js).
 *
 * @typedef {object} Config
 * @property {string} sessionSecret Signs session cookies; at least 32 characters.
 * @property {string[]} allowedOrigins Sites allowed to send changes. Empty means same-origin only.
 * @property {string} release
 */

let current = null;

export function configure(config) {
  // A guessable key would let anyone forge a session, so refuse to run without one.
  if (config.sessionSecret.length < 32) throw new Error('SESSION_SECRET is missing or shorter than 32 characters.');
  current = config;
}

export function config() {
  if (!current) throw new Error('configure() has not been called.');
  return current;
}

/** The current time. The sample data and the tests move it. */
export const clock = { now: () => Date.now() };
export const nowIso = () => new Date(clock.now()).toISOString();
