import { useWindowDimensions } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { fanOpenOf } from './pile';
import { useComingIn } from './Reveal';

/**
 * How much a pile is fanned out, from 0 to 1, as the part of the page it is in comes up the screen
 * (today-pile design D5); open where no page tells it. `onLayout` is for that part.
 */
export function useFan() {
  const { height } = useWindowDimensions();
  const { into, onLayout } = useComingIn();
  const fan = useDerivedValue(() => (into === null ? 1 : fanOpenOf(into.get(), height)));
  return { fan, onLayout };
}
