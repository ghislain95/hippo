// Renaming a type or a tag in a native prompt (explore design D13). Pure.
import { lengthOf, oneLine } from './names';

/** The most characters of a type's name (contract, RG-09). */
export const TYPE_NAME_MAX = 40;

export type RenameSubject =
  { kind: 'tag'; name: string } | { kind: 'type'; name: string; proposed: boolean };

export type RenamePrompt = {
  title: string;
  message?: string;
  defaultValue: string;
  /** The confirming button; « Renommer » without it (review design D9). */
  verb?: string;
};

/** What the prompt says, filled with the current name on one line. */
export function renamePrompt(subject: RenameSubject): RenamePrompt {
  const defaultValue = oneLine(subject.name);
  if (subject.kind === 'tag') {
    return {
      title: 'Renommer le tag',
      message: 'Minuscules, sans accent ; les espaces deviennent des tirets.',
      defaultValue,
    };
  }
  return {
    title: 'Renommer le type',
    message: subject.proposed ? "Proposé par l'IA. Renommer l'accepte." : undefined,
    defaultValue,
  };
}

export type RenameDecision =
  | { kind: 'send'; name: string }
  /** Blank, or the name shown: nothing is sent. */
  | { kind: 'nothing' }
  | { kind: 'tooLong'; message: string };

/**
 * What a typed name does: sent trimmed, the server normalising a tag (RG-58); nothing when blank
 * or unchanged; a type's name over 40 characters is refused before sending.
 */
export function renameDecision(typed: string, subject: RenameSubject): RenameDecision {
  const name = typed.trim();
  if (name === '' || name === oneLine(subject.name).trim()) {
    return { kind: 'nothing' };
  }
  if (subject.kind === 'type' && lengthOf(name) > TYPE_NAME_MAX) {
    return { kind: 'tooLong', message: "Le nom d'un type a 40 caractères au plus." };
  }
  return { kind: 'send', name };
}
