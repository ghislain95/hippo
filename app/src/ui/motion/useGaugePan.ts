import { useMemo } from 'react';
import { usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CARD_PAN } from './cardPan';
import { filledAt, placeAt, shareOf } from './gauge';
import { timingOf } from './movements';

// Read here: `timingOf` is no worklet, and the finger lets go on the UI thread.
const settling = timingOf('enter');

type Options = {
  /** The tests find the pan by this name. */
  testID: string;
  enabled: boolean;
  /** How many places the gauge has. */
  places: number;
  /** The place it is at, when no finger holds it. */
  place: SharedValue<number>;
  /** How much of it is filled, from 0 to 1: this writes it while a finger holds it. */
  filled: SharedValue<number>;
  /** Whether a finger holds it. */
  held: SharedValue<boolean>;
  /** Its width, in points; 0 before it is laid out. */
  width: SharedValue<number>;
  reducedMotion: boolean;
  /** Let go now, it would take this other place. */
  onCross: (place: number) => void;
  /** It is let go at another place than the one it was taken at. */
  onRelease: (place: number) => void;
  /** Nothing is asked: iOS took the finger away, or it let go where it took it. */
  onBack: () => void;
};

/**
 * A finger that takes the ink of a gauge sideways (news-screens design D4), followed on the UI thread. Up
 * and down stay to the scroll.
 */
export function useGaugePan({
  testID,
  enabled,
  places,
  place,
  filled,
  held,
  width,
  reducedMotion,
  onCross,
  onRelease,
  onBack,
}: Options) {
  const start = useSharedValue(0);
  /** The place it was at then, and the one it would take, let go now. */
  const taken = useSharedValue(0);
  const over = useSharedValue(0);

  const config = useMemo(() => {
    const { slop } = CARD_PAN;
    return {
      testID,
      enabled,
      maxPointers: 1,
      activeOffsetX: [-slop, slop] as [number, number],
      failOffsetY: [-slop, slop] as [number, number],
      onActivate: () => {
        'worklet';
        held.set(true);
        // From the place it is at, not from ink still on its way there: a finger that does not move sets
        // nothing else.
        start.set(shareOf(place.get(), places));
        taken.set(place.get());
        over.set(place.get());
        // Setting it stops the way it was on.
        filled.set(filled.get());
      },
      onUpdate: (event: { translationX: number }) => {
        'worklet';
        const share = filledAt(start.get(), event.translationX, width.get(), places);
        filled.set(share);
        const at = placeAt(share, places);
        if (at !== over.get()) {
          over.set(at);
          scheduleOnRN(onCross, at);
        }
      },
      onDeactivate: (event: { canceled: boolean }) => {
        'worklet';
        held.set(false);
        // Its place may have changed meanwhile: a finger that asked for nothing does not bring the one
        // before back.
        const asks = !event.canceled && over.get() !== taken.get();
        const at = asks ? over.get() : place.get();
        const share = shareOf(at, places);
        filled.set(reducedMotion ? share : withTiming(share, settling));
        if (asks) {
          scheduleOnRN(onRelease, at);
        } else {
          scheduleOnRN(onBack);
        }
      },
    };
  }, [
    enabled,
    filled,
    held,
    onBack,
    onCross,
    onRelease,
    over,
    place,
    places,
    reducedMotion,
    start,
    taken,
    testID,
    width,
  ]);

  return usePanGesture(config);
}
