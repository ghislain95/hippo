import type { components } from '@/api/schema.gen';

type NoteRequest = components['schemas']['NoteRequest'];

/**
 * What the capture note of an item asked to search or to compare (RG-158): nothing on one an older
 * server answered, or an older app copied, without the member.
 */
export function noteRequestsOf(item: { requests?: NoteRequest[] }): NoteRequest[] {
  return item.requests ?? [];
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
