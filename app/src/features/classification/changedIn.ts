/** No member sent without an answer. */
export const ANSWERED: ReadonlySet<string> = new Set();

/**
 * What an edition sends: the members of `next` that differ from those of `before`, and those already
 * sent without an answer, changed or not. The server may hold what they said: put back as they were,
 * they are still a change to send. Pure.
 */
export function changedIn<M extends object>(
  before: M,
  next: M,
  unanswered: ReadonlySet<string>,
): Partial<M> {
  const changed: Partial<M> = {};
  for (const member of Object.keys(next) as (keyof M & string)[]) {
    if (next[member] !== before[member] || unanswered.has(member)) {
      changed[member] = next[member];
    }
  }
  return changed;
}
