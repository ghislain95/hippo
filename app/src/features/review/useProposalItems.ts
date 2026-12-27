import { listItems, type LibraryEntry } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';

import { proposalKey, type ProposalRef } from './treated';

/** How many items the card of a proposal shows at most. */
export const FAN = 5;

const NONE: readonly LibraryEntry[] = [];

/**
 * The latest items a proposal is about (news-screens design D5), read in the copy; none while it is read,
 * nor when it holds none. Those of a category include the ones of the categories below it. Once it is
 * treated, they are not read again: a merge takes them elsewhere, and its card shows what it was about.
 */
export function useProposalItems(ref: ProposalRef, treated: boolean): readonly LibraryEntry[] {
  const { value } = useCopyQuery(
    ['proposal-items', proposalKey(ref)],
    (db) =>
      listItems(db, {
        ...(ref.kind === 'category' ? { categoryId: ref.id } : { type: ref.key }),
        limit: FAN,
      }),
    { enabled: !treated, kept: true },
  );
  return value ?? NONE;
}
