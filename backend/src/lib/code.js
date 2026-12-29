/**
 * The code on the back of an instrument, in three lines:
 *   SPD          short name, 3 letters
 *   M27102026    M, then day, month and year
 *   8792         number, 4 digits
 *
 * @typedef {object} Code
 * @property {string} key
 * @property {string} display
 * @property {string} short
 * @property {string} date
 * @property {string} number
 */

/** Reads a typed or scanned code; spaces, line breaks and lower case are fine. Returns a message when it is not a code. */
export function readCode(input) {
  const text = typeof input === 'string' ? input.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (!text) return 'Enter the code from the back of the instrument.';
  const match = /^([A-Z]{3})M(\d{2})(\d{2})(\d{4})(\d{4})$/.exec(text);
  if (!match) return 'The code is not complete. Copy all three lines from the back.';
  const [, short, day, month, year, number] = match;
  const date = `${year}-${month}-${day}`;
  const real = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== date || Number(year) < 2000 || Number(year) > 2099) {
    return `Check the date. ${day}-${month}-${year} is not a real date.`;
  }
  return { key: text, display: `${short} M${day}${month}${year} ${number}`, short, date, number };
}
