import type { ComponentProps } from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { partedStyle, placeOf, type Part, type Parting } from './parting';

type Props = ComponentProps<typeof Animated.View> & Part & { parting: Parting };

/**
 * A part of the shelves that makes room when a page grows from a tile (cards-that-open design D6): a line,
 * what it unfolds `under` it, or one of its tiles by its `column`. Whole and at its place until then.
 */
export function Parted({
  parting: { apart, opened, lines },
  line,
  column,
  under,
  style,
  ...props
}: Props) {
  const parted = useAnimatedStyle(() =>
    partedStyle({ line, column, under }, placeOf(lines, opened.get()), apart.get()),
  );
  return <Animated.View {...props} style={[style, parted]} />;
}
