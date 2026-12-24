import { useState } from 'react';
import { useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/**
 * What a value of the UI thread is, for React: drawn again when it changes, so only for one that
 * changes at a point of the scroll (`useCrossed`), never for a distance. `first` is what it is before
 * anything moves.
 */
export function useTold<Value extends string | number | boolean>(
  value: Pick<SharedValue<Value>, 'get'>,
  first: Value,
): Value {
  const [told, setTold] = useState<Value>(first);
  useAnimatedReaction(
    () => value.get(),
    (now, before) => {
      if (now !== (before ?? first)) {
        scheduleOnRN(setTold, now);
      }
    },
  );
  return told;
}
