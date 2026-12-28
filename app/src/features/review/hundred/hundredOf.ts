/**
 * The hundred a completion was answered (RG-153), read as what it is: nothing the server may answer
 * holds a review back. Null for anything that cannot be written on the ink, and from an older server,
 * which answers none.
 */
export function hundredOf(answer: unknown): number | null {
  const hundred =
    typeof answer === 'object' && answer !== null && 'hundred' in answer ? answer.hundred : null;
  return typeof hundred === 'number' &&
    Number.isSafeInteger(hundred) &&
    hundred > 0 &&
    hundred % 100 === 0
    ? hundred
    : null;
}
