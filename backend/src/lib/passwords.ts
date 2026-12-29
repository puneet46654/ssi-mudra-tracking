import { scryptAsync } from '@noble/hashes/scrypt.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { randomBytes } from './ids';

// Pure JavaScript so the same check runs on AWS and in the browser.
const COST = { N: 16384, r: 8, p: 1, dkLen: 64 };

/** scrypt (N=16384, r=8, p=1), 16-byte random salt, 64-byte key; hex encoded. */
export async function hashPassword(password: string): Promise<{ passwordHash: string; passwordSalt: string }> {
  const salt = randomBytes(16);
  return { passwordHash: bytesToHex(await scryptAsync(password, salt, COST)), passwordSalt: bytesToHex(salt) };
}

export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  return sameBytes(await scryptAsync(password, hexToBytes(salt), COST), hexToBytes(hash));
}

/** Compares without stopping at the first difference. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i]! ^ b[i]!;
  return difference === 0;
}

// No 0/O, 1/l/I, so it can be read out and typed on a tablet.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';

/** Password the administrator hands over: four letters, four digits, four letters (about 58 bits). */
export function newPassword(): string {
  const pick = (alphabet: string, count: number) => {
    let out = '';
    while (out.length < count) for (const b of randomBytes(8)) if (b < 256 - (256 % alphabet.length) && out.length < count) out += alphabet[b % alphabet.length];
    return out;
  };
  return `${pick(LETTERS, 4)}-${pick(DIGITS, 4)}-${pick(LETTERS, 4)}`;
}
