import type { components } from '@/api/schema.gen';

type NoteRequest = components['schemas']['NoteRequest'];

/**
 * What the capture note of an item asked to search or to compare (RG-158): nothing on one an older
 * server answered, or an older app copied, without the member.
 */
export function noteRequestsOf(item: { requests?: NoteRequest[] }): NoteRequest[] {
  return item.requests ?? [];
}

/**
 * The requests of an item whose note asks nothing more: each answer alone, as it was given, since it
 * stays until « Retirer » (RG-158).
 */
export function answeredAlone(requests: readonly NoteRequest[]): NoteRequest[] {
  return requests.flatMap(({ kind, answer }) =>
    answer === null
      ? []
      : [{ kind, state: 'answered', state_at: answer.answered_at, asked: answer.asked, answer }],
  );
}

/** The items that the answers of an item set beside it. */
export function comparedIdsOf(item: { requests?: NoteRequest[] }): string[] {
  return noteRequestsOf(item).flatMap(
    ({ answer }) => answer?.compared.map((compared) => compared.item_id) ?? [],
  );
}

/** The sentences found on the web for the requests of an item. */
export function askedSentencesOf(item: { requests?: NoteRequest[] }): string[] {
  return noteRequestsOf(item).flatMap(
    ({ answer }) => answer?.sentences.map(({ text }) => text) ?? [],
  );
}
