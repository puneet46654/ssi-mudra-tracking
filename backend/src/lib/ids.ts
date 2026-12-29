import { clock } from '../config';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32

export const randomBytes = (size: number) => globalThis.crypto.getRandomValues(new Uint8Array(size));

/** ULID: 26 characters, sortable by creation time, URL-safe, 80 random bits. */
export function newId(now = clock.now()): string {
  let time = '';
  let t = now;
  for (let i = 0; i < 10; i++) { time = ALPHABET[t % 32] + time; t = Math.floor(t / 32); }
  return time + [...randomBytes(16)].map((b) => ALPHABET[b % 32]).join('');
}
