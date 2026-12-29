import { useEffect, useEffectEvent, useState } from 'react';

import { success } from '@/ui/haptics';

/**
 * What was seen of the last page since the review was opened (steady-motion design D3): nothing yet; a card
 * `reached` it, and the iPhone has vibrated; it was `seen`, and does not enter again.
 */
export type Ending = 'new' | 'reached' | 'seen';

type Page = {
  /** A card brought it: it was not there when the cards were first shown. */
  reached: boolean;
  /** It is on the screen, or on its way to it. */
  up: boolean;
  ending: Ending;
  onEnding: (ending: Ending) => void;
};

/**
 * Whether the last page enters: brought by a card, for the first time it is seen so, not on opening the
 * review there. The iPhone vibrates once, as a card first reaches it; the entrance is spent later, when it
 * is seen.
 */
export function useCelebration({ reached, up, ending, onEnding }: Page): boolean {
  const [celebrates] = useState(reached && ending !== 'seen');
  const arrive = useEffectEvent(() => {
    if (ending !== 'new') {
      return;
    }
    if (reached) {
      success();
    }
    onEnding(reached ? 'reached' : 'seen');
  });
  useEffect(() => arrive(), []);
  const show = useEffectEvent(() => onEnding('seen'));
  useEffect(() => {
    if (celebrates && up) {
      show();
    }
  }, [celebrates, up]);
  return celebrates;
}
