import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useParallax, type ScrollDistance } from '@/ui/motion/scroll';

/** How far each goes down in the scene, as a share of the scroll: the further it is, the more. */
const SHARES = { sun: 0.34, far: 0.2, middle: 0.1 };

type Props = {
  of: keyof typeof SHARES;
  depth: ScrollDistance;
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  testID: string;
};

/** What is behind the front wave, and leaves slower than the page (today-scene design D3). */
export function Layer({ of, depth, style, ...props }: Props) {
  return <Animated.View {...props} style={[style, useParallax(depth, SHARES[of])]} />;
}
