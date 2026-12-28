import { useEffect, useState } from 'react';

import { useStackNavigation } from '@/ui/stackNavigation';

import { useOpening } from './openingSea';
import { COVERS_MS, FALLS_MS } from './seaClock';

/** How long the review waits for iOS to tell that it shows it, before its slide comes back all the same (ms). */
const TOLD_BY = COVERS_MS + FALLS_MS;

/**
 * What the review and the sea it opened under tell each other (rising-sea design D2, D3). The sea is told
 * once iOS shows the review, then once it was `answered`: it has more than its wait to show. Gives the
 * `animation` of its screen, asked again by iOS for each transition: none under the sea, which hides it,
 * then the slide of iOS, or the way back would have none and would not follow the finger. Opened without
 * the sea, the slide from its first drawing.
 */
export function useUnderSea(answered: boolean): 'none' | 'default' {
  const { covers, shown } = useOpening();
  const navigation = useStackNavigation();
  const [underSea] = useState(covers);
  const [appeared, setAppeared] = useState(false);

  useEffect(
    () =>
      // Shown, or already covered by another screen: either way the sea hides nothing of what was left.
      navigation.addListener('transitionEnd', () => setAppeared(true)),
    [navigation],
  );
  // iOS may show the screen that comes over it and never tell of this one.
  useEffect(() => navigation.addListener('blur', () => shown(false)), [navigation, shown]);
  // Nor of anything once it is taken away: what it leaves is not hidden either.
  useEffect(() => () => shown(false), [shown]);
  useEffect(() => {
    if (!underSea || appeared) {
      return;
    }
    const timer = setTimeout(() => setAppeared(true), TOLD_BY);
    return () => clearTimeout(timer);
  }, [underSea, appeared]);

  useEffect(() => {
    if (appeared) {
      shown(answered);
    }
  }, [appeared, answered, shown]);

  return underSea && !appeared ? 'none' : 'default';
}
