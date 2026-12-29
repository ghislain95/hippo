import { createContext, useContext } from 'react';

import { SelfDrawnStroke } from '@/ui/art/InkStroke';

/** Whether the stroke of the page of « Pas à pas » it is in is drawn: `StepMode` says it. */
export const StepInkedContext = createContext(true);

/**
 * The stroke under the name of a step, right after it (living-fiche design D7): drawn each time its page is
 * the one shown, its dot last, and taken back out of sight (steady-motion design D2). Nothing else waits
 * there: one cooks with what is under it.
 */
export function StepStroke() {
  return <SelfDrawnStroke there={useContext(StepInkedContext)} />;
}
