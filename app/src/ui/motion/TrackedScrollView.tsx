import type { Ref } from 'react';
import type { ScrollViewInstance, ScrollViewProps } from 'react-native';
import Animated from 'react-native-reanimated';

import { useScrollWriter, type ScrollPosition } from './scroll';

type Props = Omit<ScrollViewProps, 'onScroll'> & {
  ref?: Ref<ScrollViewInstance>;
  position: ScrollPosition;
};

/** A scroll view that writes its position (motion-foundation design D5): `Screen` draws it. */
export function TrackedScrollView({ position, ...props }: Props) {
  const onScroll = useScrollWriter(position);
  return <Animated.ScrollView {...props} onScroll={onScroll} />;
}
