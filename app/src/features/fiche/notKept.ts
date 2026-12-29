import { tell } from '@/features/classification/dialogs';
import { followTexts } from '@/features/follow/texts';

/** The queue could not be written: nothing was done, and the gesture says so; `then`, once that is read. */
export const notKept = (then?: () => void) =>
  tell({ title: followTexts.notKept, message: followTexts.notKeptHint }, then);

/** An « Annuler » that the iPhone could not keep says so, as the gesture itself does. */
export function saidWhenLost(undone: Promise<unknown>): void {
  undone.catch(() => notKept());
}
