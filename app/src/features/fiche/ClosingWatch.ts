import { useEffect } from 'react';

import { useTransitionValues } from '@/ui/motion/useTransitionValues';
import { useStackNavigation } from '@/ui/stackNavigation';

/** How far a closing has gone once nobody holds it any more: iOS then runs to 1 at once. */
const LET_GO = 0.9;

/**
 * Tells that the fiche is going back into its card, half a second or so before iOS says that it has: the
 * tabs then come back with it (cards-that-open design D10). A fiche that is only pulled goes less far;
 * one let go too soon, or brought back, takes it back. A leaf (`useTransitionValues`).
 */
export function ClosingWatch({ onChange }: { onChange: (closing: boolean) => void }): null {
  const navigation = useStackNavigation();
  const movement = useTransitionValues();
  const progress = movement?.progress;
  const goingForward = movement?.goingForward;
  useEffect(() => {
    let closing = false;
    // Covered by another fiche or by a `Modal`, it makes the same movement as it does closing. iOS tells
    // this value when it changes only: until then, the fiche has just opened.
    let covered = true;
    const stay = () => {
      closing = false;
      onChange(false);
    };
    const stops = [
      navigation.addListener('transitionStart', ({ data }) => {
        if (data.closing) {
          closing = true;
        } else {
          stay();
        }
      }),
      navigation.addListener('gestureCancel', stay),
    ];
    const way = goingForward?.addListener(({ value }) => {
      covered = value === 1;
    });
    const gone = progress?.addListener(({ value }) => {
      if (closing && !covered && value >= LET_GO) {
        onChange(true);
      }
    });
    return () => {
      stops.forEach((stop) => stop());
      if (way !== undefined) {
        goingForward?.removeListener(way);
      }
      if (gone !== undefined) {
        progress?.removeListener(gone);
      }
    };
  }, [goingForward, navigation, onChange, progress]);
  return null;
}
