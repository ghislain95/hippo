import type { ComponentProps } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { partedStyle, placeOf, type Part, type Parting } from './parting';
import type { ScrollDistance } from './scroll';

type Props = ComponentProps<typeof Animated.View> &
  Part & {
    parting: Parting;
    /** How far a fast scroll has it from its place (`useSlack`). */
    slack?: ScrollDistance;
  };

/**
 * A part of the shelves that makes room when a page grows from a tile (cards-that-open design D6): a line,
 * what it unfolds `under` it, or one of its tiles by its `column`. Whole and at its place until then.
 */
export function Parted({
  parting: { apart, opened, lines },
  line,
  column,
  under,
  slack,
  style,
  ...props
}: Props) {
  const parted = useAnimatedStyle(() =>
    partedStyle(
      { line, column, under },
      placeOf(lines, opened.get()),
      apart.get(),
      slack?.get() ?? 0,
    ),
  );
  return <Animated.View {...props} style={[style, parted]} />;
}
