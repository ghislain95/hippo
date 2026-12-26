// What the answer to a network action of the fiche means for the user (item-fiche design D14).
// Pure: an outcome keeps a status, a problem type and the server's `detail`, never the request.
import { alertOf, type AlertText, type WriteOutcome } from '@/features/classification/problems';

import { changesNotSentText } from './analysisWaitText';
import { actionTexts, GONE } from './texts';

/** The actions of the fiche that need the network, never queued (RG-102). */
export type NetworkAction = 'retry' | 'analyze' | 'delete';

/**
 * What becomes of an action. Nothing was asked of the server when changes of its item still wait, or
 * when it refused one.
 */
export type ActionOutcome =
  WriteOutcome<unknown> | { kind: 'changesWaiting' } | { kind: 'changesRefused' };

const PROBLEM = 'urn:hippo:problem:';

/** Whether the item is gone from the server after the action: deleted, or already gone. */
export function itemGone(action: NetworkAction, outcome: ActionOutcome): boolean {
  return action === 'delete' && (outcome.kind === 'done' || outcome.kind === 'gone');
}

/** The alert that tells an outcome; null when nothing is said (a success, a gesture refused). */
export function actionAlertOf(action: NetworkAction, outcome: ActionOutcome): AlertText | null {
  if (outcome.kind === 'done' || outcome.kind === 'busy' || itemGone(action, outcome)) {
    return null;
  }
  if (outcome.kind === 'changesRefused') {
    // `ReplayRefusals` says it, whatever sent the change.
    return null;
  }
  if (outcome.kind === 'changesWaiting') {
    return changesNotSentText;
  }
  if (outcome.kind === 'gone') {
    return { title: GONE };
  }
  if (outcome.kind === 'noAnswer') {
    if (action === 'analyze') {
      // It may have run (the server gives it 5 minutes): never sent again (RG-33).
      return { title: actionTexts.analysisNoAnswer, message: actionTexts.analysisNoAnswerHint };
    }
    if (action === 'delete') {
      return { title: actionTexts.deleteNoAnswer };
    }
  }
  if (outcome.kind === 'refused' && action === 'analyze') {
    switch (outcome.type) {
      case `${PROBLEM}analysis-busy`:
        return { title: actionTexts.analysisBusy };
      case `${PROBLEM}budget-exceeded`:
        return { title: actionTexts.budgetExceeded };
      case `${PROBLEM}analysis-unavailable`:
        return { title: actionTexts.analysisUnavailable };
    }
  }
  // The token refused, no answer to a retry, any other refusal with the server's detail: said as
  // the management writes say them (« Hippo a refusé »); the subject is not part of these texts.
  return alertOf(outcome, 'category');
}
