import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  Pressable as NativePressable,
  type PressableProps,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf } from './movements';

type State = { pressed: boolean };

type Props = Omit<PressableProps, 'style' | 'children'> & {
  ref?: Ref<ViewInstance>;
  style?: StyleProp<ViewStyle> | ((state: State) => StyleProp<ViewStyle>);
  children?: ReactNode | ((state: State) => ReactNode);
  /**
   * Before a press shows (ms). By default, a scroll that starts on it takes the touch meanwhile;
   * longer for what a finger takes sideways, which starts slower.
   */
  pressDelay?: number;
};

const AnimatedPressable = Animated.createAnimatedComponent(NativePressable);

const transition = transitionOf('press', 'transform');
const atRest = { ...transition, transform: [{ scale: 1 }] };
const givingWay = { ...transition, transform: [{ scale: 0.97 }] };

/**
 * React Native's `Pressable`, that gives way under the finger (motion-foundation design D3): for a
 * button, a card or a row that opens something. What is touched many times in a row (a tick, a
 * switch, a row that unfolds) keeps React Native's. With reduced motion it keeps its size: its
 * pressed colour, given by the caller, answers alone.
 */
export function Pressable({
  ref,
  style,
  children,
  pressDelay = 50,
  onPressIn,
  onPressOut,
  ...props
}: Props) {
  const reducedMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  // An animated component gives its view to the ref it is mounted with, never to a later one: a row
  // that takes the place of another in a list would leave its new ref empty.
  const view = useRef<ViewInstance>(null);
  useImperativeHandle<ViewInstance | null, ViewInstance | null>(ref, () => view.current, []);
  return (
    <AnimatedPressable
      {...props}
      ref={view}
      unstable_pressDelay={pressDelay}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[
        typeof style === 'function' ? style({ pressed }) : style,
        reducedMotion ? null : pressed ? givingWay : atRest,
      ]}
    >
      {typeof children === 'function' ? children({ pressed }) : children}
    </AnimatedPressable>
  );
}
