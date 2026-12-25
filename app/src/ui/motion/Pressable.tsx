import {
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import {
  Pressable as NativePressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { useShadow } from '@/ui/relief';
import type { ShadowLevel } from '@/ui/theme/theme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { dropPlaceOf, InkDrop, type DropPlace } from './InkDrop';
import { useGivingWay } from './useGivingWay';

type State = { pressed: boolean };

type Props = Omit<PressableProps, 'style' | 'children'> & {
  ref?: Ref<ViewInstance>;
  style?: StyleProp<ViewStyle> | ((state: State) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: State) => ReactNode);
  /**
   * Before a press shows (ms). By default, a scroll that starts on it takes the touch meanwhile, even
   * when the thumb rests a moment first; longer for what a finger takes sideways, which starts slower.
   * A shorter tap shows as the finger is lifted.
   */
  pressDelay?: number;
  /**
   * What spreads from the finger: the ink of the theme by default; the colour written on a filled
   * surface; null for what answers by fading (a text or an icon alone, a row without a pressed colour),
   * whose text it would leave unreadable, and in a bar on glass.
   */
  drop?: string | null;
  /**
   * How high it stands above the page; under a finger, one level less (`ui/relief`). On a page only, for
   * what opens something. What clips is a `card`: at `row`, its content would change place under the
   * finger.
   */
  raised?: Exclude<ShadowLevel, 'held'>;
  /** False in what gives way for it, with its shadow (`SwipeRow`): it keeps its size in it. */
  givesWay?: boolean;
};

const AnimatedPressable = Animated.createAnimatedComponent(NativePressable);

/**
 * React Native's `Pressable`, that gives way under the finger (motion-foundation design D3): for a
 * button, a card or a row that opens something. What is touched many times in a row (a tick, a
 * switch, a row that unfolds) keeps React Native's. A drop of ink spreads in it from the finger
 * (touch-and-depth design D1). With reduced motion it keeps its size, without a drop: its pressed colour,
 * given by the caller, answers alone.
 */
export function Pressable({
  ref,
  style,
  children,
  pressDelay = 130,
  drop,
  raised,
  givesWay = true,
  onPressIn,
  onPressOut,
  onTouchStart,
  ...props
}: Props) {
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  /** The drop that spreads, and which touch it is from: another one is another drop. */
  const [dropped, setDropped] = useState<{ place: DropPlace; touch: number } | null>(null);
  const onOver = useCallback(() => setDropped(null), []);
  // An animated component gives its view to the ref it is mounted with, never to a later one: a row
  // that takes the place of another in a list would leave its new ref empty.
  const view = useRef<ViewInstance>(null);
  useImperativeHandle<ViewInstance | null, ViewInstance | null>(ref, () => view.current, []);
  const shadow = useShadow(raised ?? null, pressed);
  const size = useGivingWay(givesWay ? pressed : null);
  const own = typeof style === 'function' ? style({ pressed }) : style;
  const letGo = (event: GestureResponderEvent) => {
    setPressed(false);
    onPressOut?.(event);
  };
  return (
    <AnimatedPressable
      {...props}
      ref={view}
      unstable_pressDelay={pressDelay}
      onPressIn={(event) => {
        setPressed(true);
        const place = drop === null || reducedMotion ? null : dropPlaceOf(view.current, event);
        setDropped((before) => place && { place, touch: (before?.touch ?? 0) + 1 });
        onPressIn?.(event);
      }}
      onPressOut={letGo}
      onTouchStart={(event) => {
        // After a quick tap, React Native keeps the press a moment; a touch that follows meanwhile makes
        // it forget to let go, for good if a scroll takes that touch. Not for a second finger.
        if (pressed && event.nativeEvent.touches.length < 2) {
          letGo(event);
        }
        onTouchStart?.(event);
      }}
      style={[own, shadow, size]}
    >
      {typeof children === 'function' ? children({ pressed }) : children}
      {drop !== null && dropped !== null ? (
        <InkDrop key={dropped.touch} place={dropped.place} colour={drop} of={own} onOver={onOver} />
      ) : null}
    </AnimatedPressable>
  );
}
