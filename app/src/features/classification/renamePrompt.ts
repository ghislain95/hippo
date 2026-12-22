// Renaming a tag in a native prompt (explore design D13). Pure.
import { oneLine } from './names';

export type RenamePrompt = {
  title: string;
  message?: string;
  defaultValue: string;
  /** The confirming button; « Renommer » without it (review design D9). */
  verb?: string;
};

/** What the prompt of a tag says, filled with its current name on one line. */
export function renamePrompt(stored: string): RenamePrompt {
  return {
    title: 'Renommer le tag',
    message: 'Minuscules, sans accent ; les espaces deviennent des tirets.',
    defaultValue: oneLine(stored),
  };
}

export type RenameDecision =
  | { kind: 'send'; name: string }
  /** Blank, or the name shown: nothing is sent. */
  | { kind: 'nothing' };

/**
 * What a name typed for the tag `stored` does: sent trimmed, the server normalising it (RG-58);
 * nothing when blank or unchanged.
 */
export function renameDecision(typed: string, stored: string): RenameDecision {
  const name = typed.trim();
  return name === '' || name === oneLine(stored).trim()
    ? { kind: 'nothing' }
    : { kind: 'send', name };
}
