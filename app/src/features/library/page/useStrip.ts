import { useHeaderHeight } from 'expo-router/react-navigation';
import { useDerivedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCrossed, type Crossed } from '@/ui/motion/useCrossed';
import { useTold } from '@/ui/motion/useTold';

import { useListAround } from '../followedList';

/** The most a native bar takes under the status bar, its large title folded: 54 points on iOS 26. */
const FOLDED = 60;

type Strip = {
  /** How far down the window it goes. */
  height: number;
  /** The header of the page has gone under it. */
  past: Crossed;
  /** The same, told to React. */
  turned: boolean;
};

/**
 * What stands under the native bar of a category's page, over its list (`HeaderStrip`): as high as the
 * bar once its large title is folded. Unfolded, the title is on the header itself; while a search is
 * typed, the bar is shorter, and the page starts right under it. To be read inside an `ItemList`.
 */
export function useStrip(): Strip {
  const { position, opening } = useListAround();
  const height = Math.min(useHeaderHeight(), useSafeAreaInsets().top + FOLDED);
  const beyond = useDerivedValue(() => position.get() + height - opening.get());
  const past = useCrossed(beyond);
  const turned = useTold(past, false);
  return { height, past, turned };
}
