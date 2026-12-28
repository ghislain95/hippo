import { createContext, useContext } from 'react';

import { SelfDrawnStroke } from '@/ui/art/InkStroke';

/** Whether the page of « Pas à pas » it is in is the one shown, or was: `StepMode` says it. */
export const StepShownContext = createContext(true);

/**
 * The stroke under the name of a step, right after it (living-fiche design D7): drawn the first time its page
 * is the one shown, its dot last, whole ever since. Nothing else waits there: one cooks with what is under it.
 */
export function StepStroke() {
  return <SelfDrawnStroke there={useContext(StepShownContext)} />;
}
