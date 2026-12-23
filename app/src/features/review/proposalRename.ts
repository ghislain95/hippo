// Renaming a proposal from the review accepts it (mockup S1, review design D9, RG-72). Pure.
import { NAME_MAX } from '@/features/classification/categoryChanges';
import { lengthOf, oneLine } from '@/features/classification/names';
import type { RenamePrompt } from '@/features/classification/renamePrompt';
import { TYPE_NAME_MAX } from '@/features/classification/typeChanges';

import type { ProposalRef } from './treated';

/** The prompt « Renommer et accepter », filled with the name on one line, confirmed by « Accepter ». */
export function proposalRenamePrompt(ref: ProposalRef): RenamePrompt {
  return {
    title: 'Renommer et accepter',
    // The AI reads a category's name to file items (RG-52); a type has no such sentence (S1).
    message:
      ref.kind === 'category'
        ? "Le nouveau nom est lu par l'IA pour ranger tes éléments."
        : undefined,
    defaultValue: oneLine(ref.name),
    verb: 'Accepter',
  };
}

export type ProposalRenameDecision =
  /** Blank: nothing is sent. */
  | { kind: 'nothing' }
  /** The name shown: accepted as is, its stored name never sent back. */
  | { kind: 'accept' }
  /** A new name, sent with the status `active` in one write. */
  | { kind: 'send'; name: string }
  | { kind: 'tooLong'; message: string };

/** What a typed name does to a proposal. */
export function proposalRenameDecision(typed: string, ref: ProposalRef): ProposalRenameDecision {
  const name = typed.trim();
  if (name === '') {
    return { kind: 'nothing' };
  }
  if (name === oneLine(ref.name).trim()) {
    return { kind: 'accept' };
  }
  if (ref.kind === 'category' && lengthOf(name) > NAME_MAX) {
    return { kind: 'tooLong', message: '50 caractères au plus.' };
  }
  if (ref.kind === 'type' && lengthOf(name) > TYPE_NAME_MAX) {
    return { kind: 'tooLong', message: "Le nom d'un type a 40 caractères au plus." };
  }
  return { kind: 'send', name };
}
