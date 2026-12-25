import { useEffect } from 'react';
import {
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { dropOf, movements } from './movements';

/** Where a drop starts, from the corner of its control, and how far it goes, in points. */
export type DropPlace = { x: number; y: number; radius: number };

type Measured = Pick<ViewInstance, 'getBoundingClientRect'>;

/** What a view takes of the window; null for one that has no place in it. */
function rectOf(view: Measured) {
  const rect = view.getBoundingClientRect();
  return rect.width === 0 && rect.height === 0 ? null : rect;
}

/**
 * Where a finger is in a control. iOS counts it from the deepest view under the finger: the two views are
 * placed in the same window, whatever the scroll or a native bar moved. A text inside another has no
 * place: iOS counts from the closest view around it that has one. The middle, when nothing tells where
 * the finger is; null for a control that has no place itself.
 */
export function dropPlaceOf(
  control: Measured | null,
  event: GestureResponderEvent,
): DropPlace | null {
  const room = control === null ? null : rectOf(control);
  if (room === null) {
    return null;
  }
  const { target, nativeEvent } = event;
  let [x, y] = [room.width / 2, room.height / 2];
  let view: Pick<ViewInstance, 'getBoundingClientRect' | 'parentElement'> | null =
    typeof target === 'object' ? target : null;
  while (view !== null) {
    const under = rectOf(view);
    if (under !== null) {
      x = under.x + nativeEvent.locationX - room.x;
      y = under.y + nativeEvent.locationY - room.y;
      break;
    }
    view = view.parentElement;
  }
  return {
    x,
    y,
    radius: Math.hypot(Math.max(x, room.width - x), Math.max(y, room.height - y)),
  };
}

const CORNERS = [
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
] as const satisfies (keyof ViewStyle)[];

/** The round corners of a control, which cut its drop. */
function cornersOf(style: StyleProp<ViewStyle>): ViewStyle {
  const own: ViewStyle = StyleSheet.flatten(style) ?? {};
  return Object.fromEntries(
    CORNERS.flatMap((corner) => (own[corner] === undefined ? [] : [[corner, own[corner]]])),
  );
}

type Props = {
  place: DropPlace;
  /** The ink of the theme by default. */
  colour?: string;
  /** The style of the control. */
  of: StyleProp<ViewStyle>;
  /** Nothing of it is seen any more: to take away. */
  onOver: () => void;
};

/**
 * The ink that spreads in a control from where it is touched (touch-and-depth design D1): two views, over
 * what the control holds, that last less than half a second; none with reduced motion. Only `Pressable`
 * draws it, a new one for each touch.
 */
export function InkDrop({ place: { x, y, radius }, colour, of, onOver }: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    const timer = setTimeout(onOver, movements.drop.duration);
    return () => clearTimeout(timer);
  }, [onOver]);
  return reducedMotion ? null : (
    <View {...DECORATION} testID="ink-drop" style={[styles.room, cornersOf(of)]}>
      <Animated.View
        testID="ink-drop-circle"
        style={[
          styles.circle,
          {
            left: x - radius,
            top: y - radius,
            width: 2 * radius,
            height: 2 * radius,
            borderRadius: radius,
            backgroundColor: colour ?? theme.colors.text,
          },
          SPREADS,
        ]}
      />
    </View>
  );
}

/** The very same at each drawing: Reanimated plays another one from its start. */
const SPREADS = dropOf();

const styles = StyleSheet.create({
  room: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  circle: {
    // Unseen until the engine plays its animation, which starts a moment after it is drawn: it would
    // show as a full disc over the control.
    opacity: 0,
    position: 'absolute',
  },
});
