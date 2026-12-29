import { ulid, ulidBetween } from './ulid';

/** Four bits a digit, enough to tell two iPhones apart: nothing is protected by them. */
const randomHex = (digits: number) =>
  Array.from({ length: digits }, () => Math.floor(Math.random() * 16).toString(16)).join('');

/** A new name, for what the server knows again by it: a completion, what a user did to a passage. */
export const newUlid = (): string => ulid(Date.now(), randomHex(20));

/**
 * The same for what is read between two others in the order of their ids: the one of this moment when it is
 * there already. Without any place between them, it is the one of this moment still: after them, and kept.
 */
export function newUlidBetween(low: string | null, high: string | null): string {
  const now = newUlid();
  return (low === null || low < now) && (high === null || now < high)
    ? now
    : (ulidBetween(low, high, randomHex(40)) ?? now);
}
