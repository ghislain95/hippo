/** Crockford's base 32, the alphabet of a ULID. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Twenty bits per group of four characters: every step stays an exact integer. */
const GROUP_HEX_DIGITS = 5;

/**
 * The capture id of RG-08 (ADR-0035): a ULID, the 48 bits of `ms` (Unix time) then 80 random bits
 * given as 20 hex digits, in Crockford's base 32 (26 characters). Pure: the clock and SQLite's
 * randomness are the caller's (app-capture design D2). Same encoding as the share extension's
 * `Ulid.swift`.
 */
export function ulid(ms: number, randomHex: string): string {
  if (!/^[0-9A-Fa-f]{20}$/.test(randomHex)) {
    throw new Error('A capture id needs 80 bits of randomness');
  }
  let id = encode(ms, 10);
  for (let at = 0; at < randomHex.length; at += GROUP_HEX_DIGITS) {
    id += encode(parseInt(randomHex.slice(at, at + GROUP_HEX_DIGITS), 16), 4);
  }
  return id;
}

/** The last `characters` × 5 bits of `value`, most significant first; no bitwise operator: 48 bits. */
function encode(value: number, characters: number): string {
  let text = '';
  let rest = value;
  for (let i = 0; i < characters; i++) {
    text = ALPHABET.charAt(rest % 32) + text;
    rest = Math.floor(rest / 32);
  }
  return text;
}

/** Above every ULID: its first character is 7 at most, for 128 bits in 26 characters of 5. */
const TOP = 1n << 128n;

/**
 * A ULID after `low` and before `high`, null for no end, drawn from all of those there are by 160 random bits
 * given as 40 hex digits: two iPhones that ask for the same place do not meet. It says no moment. Null when
 * the two are neighbours: there is none between them. Pure, as `ulid`.
 */
export function ulidBetween(
  low: string | null,
  high: string | null,
  randomHex: string,
): string | null {
  if (!/^[0-9A-Fa-f]{40}$/.test(randomHex)) {
    throw new Error('An id between two others needs 160 bits of randomness');
  }
  const first = low === null ? 0n : valueOf(low) + 1n;
  const end = high === null ? TOP : valueOf(high);
  const room = (end < TOP ? end : TOP) - first;
  return room <= 0n ? null : textOf(first + (BigInt(`0x${randomHex}`) % room));
}

const valueOf = (id: string): bigint =>
  [...id].reduce((value, digit) => value * 32n + BigInt(ALPHABET.indexOf(digit)), 0n);

function textOf(value: bigint): string {
  let text = '';
  for (let rest = value; text.length < 26; rest /= 32n) {
    text = ALPHABET.charAt(Number(rest % 32n)) + text;
  }
  return text;
}
