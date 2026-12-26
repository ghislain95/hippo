import { useEffect, useEffectEvent, useState } from 'react';

import { success } from '@/ui/haptics';

/**
 * Whether the last page was reached by a card for the first time of this review, not on opening it
 * there: the iPhone then vibrates, once, as the page is first drawn.
 */
export function useCelebration(reached: boolean, ended: boolean, onEnd: () => void): boolean {
  const [celebrates] = useState(reached && !ended);
  const tell = useEffectEvent(() => {
    if (celebrates) {
      success();
    }
    onEnd();
  });
  useEffect(() => tell(), []);
  return celebrates;
}
