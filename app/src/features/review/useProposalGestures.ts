import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { askName, tell } from '@/features/classification/dialogs';
import type { WriteOutcome } from '@/features/classification/problems';
import { reportOutcome } from '@/features/classification/useClassificationActions';
import { useClassificationWrites } from '@/features/classification/useClassificationWrites';

import { proposalRenameDecision, proposalRenamePrompt } from './proposalRename';
import type { ProposalRef, Treatment } from './treated';
import { REVIEW_MUTATION_KEY } from './useCompleteReview';

const NAME_TAKEN = 'Ce nom est déjà pris. Pour réunir les deux, fusionne-les.';

/**
 * The three gestures of a proposal (mockups R2, S1, review design D9), through the management
 * writes of the shelves: online only, one write at a time (the completion included), a sync after
 * each attempt. `onTreated` is told of an accept or a rename the server answered; a merge is told
 * by the merge sheet (`mergeEvents`).
 */
export function useProposalGestures(onTreated: (ref: ProposalRef, treatment: Treatment) => void) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const writes = useClassificationWrites();
  const completing = useIsMutating({ mutationKey: REVIEW_MUTATION_KEY }) > 0;

  /** Read now, not at the last render: a completion may have started meanwhile. */
  const completionWaits = () => queryClient.isMutating({ mutationKey: REVIEW_MUTATION_KEY }) > 0;

  /** The status `active`, with a new name or not, in one write. */
  const activate = (ref: ProposalRef, name?: string): Promise<WriteOutcome<{ name: string }>> => {
    const body =
      name === undefined ? { status: 'active' as const } : { name, status: 'active' as const };
    return ref.kind === 'category'
      ? writes.updateCategory({ id: ref.id, body })
      : writes.updateContentType({ key: ref.key, body });
  };

  const accept = async (ref: ProposalRef) => {
    if (completionWaits()) {
      return;
    }
    const outcome = await activate(ref);
    if (outcome.kind === 'done') {
      onTreated(ref, { kind: 'accepted' });
    } else {
      reportOutcome(outcome, ref.kind);
    }
  };

  const rename = async (ref: ProposalRef) => {
    if (completionWaits()) {
      return;
    }
    const typed = await askName(proposalRenamePrompt(ref));
    const refused = typed === null ? null : await acceptAs(ref, typed);
    if (refused !== null) {
      tell({ title: refused });
    }
  };

  /** Accepts a proposal under the name typed; why that name cannot be sent, null otherwise. */
  const acceptAs = async (ref: ProposalRef, typed: string): Promise<string | null> => {
    if (completionWaits()) {
      return null;
    }
    const decision = proposalRenameDecision(typed, ref);
    switch (decision.kind) {
      case 'nothing':
        return null;
      case 'tooLong':
        return decision.message;
      case 'accept':
        await accept(ref);
        return null;
      case 'send': {
        const outcome = await activate(ref, decision.name);
        if (outcome.kind === 'done') {
          onTreated(ref, { kind: 'renamed', to: outcome.data.name });
        } else if (outcome.kind === 'nameTaken') {
          tell({ title: NAME_TAKEN });
        } else {
          reportOutcome(outcome, ref.kind);
        }
        return null;
      }
    }
  };

  const merge = (ref: ProposalRef) => {
    if (writes.pending || completionWaits()) {
      return;
    }
    router.navigate({
      pathname: '/merge/[kind]/[id]',
      params: { kind: ref.kind, id: ref.kind === 'category' ? String(ref.id) : ref.key },
    });
  };

  return {
    /** A management write or the completion waits: every gesture is disabled. */
    pending: writes.pending || completing,
    accept,
    /** In the native prompt: in the list, and at the accessibility text sizes. */
    rename,
    /** On the card, whose field keeps what was typed. */
    acceptAs,
    merge,
  };
}
