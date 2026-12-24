// What the answer to « Retirer » means below a fiche (RG-102): for a link to another fiche (RG-144)
// as for what was found on the web (RG-143). Pure.
import { alertOf, type AlertText, type WriteOutcome } from '@/features/classification/problems';

import { removalTexts } from './texts';

/** Whether it is gone from the server after a removal: now, or already before. */
export function wasRemoved(outcome: WriteOutcome<unknown>): boolean {
  return outcome.kind === 'done' || outcome.kind === 'gone';
}

/** The alert that tells the outcome of a removal; null when nothing is said. */
export function removalAlertOf(outcome: WriteOutcome<unknown>): AlertText | null {
  if (wasRemoved(outcome)) {
    return null;
  }
  // Any other outcome is said as the management writes say it; the subject is not part of it.
  return outcome.kind === 'noAnswer'
    ? { title: removalTexts.noAnswer }
    : alertOf(outcome, 'category');
}
