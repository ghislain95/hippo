import { memo, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { MAX_TINT } from '@/ui/colour';
import { useIndentation } from '@/ui/indentation';
import { transitionOf } from '@/ui/motion/movements';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Mark } from './dropAt';

type Props = { scrolled: Animated.Value; mark: Mark | null };

type LineMark = Extract<Mark, { kind: 'line' }>;
type FrameMark = Extract<Mark, { kind: 'frame' }>;
/** The last line and the last frame shown since a place was found: each slides from where it was. */
type Marks = { of: Mark | null; line: LineMark | null; frame: FrameMark | null };

const NO_MARK: Marks = { of: null, line: null, frame: null };

/**
 * Where the row dragged would go: a line between two rows, a frame on one. It slides from one place to the
 * next, the line giving way to the frame and back. Above the copy, in a layer that the native side moves
 * with the list (category-order design D9).
 */
export const DropMark = memo(function DropMark({ scrolled, mark }: Props) {
  // One node for good: another at each place would detach the native one, and the mark would jump.
  const [rise] = useState(() => Animated.multiply(scrolled, -1));
  const [marks, setMarks] = useState(NO_MARK);
  if (marks.of !== mark) {
    setMarks(mark === null ? NO_MARK : { ...marks, of: mark, [mark.kind]: mark });
  }
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      style={[styles.layer, styles.wide, { transform: [{ translateY: rise }] }]}
    >
      {marks.line === null ? null : <Line {...marks.line} shown={mark?.kind === 'line'} />}
      {marks.frame === null ? null : <Frame {...marks.frame} shown={mark?.kind === 'frame'} />}
    </Animated.View>
  );
});

/** At `y` in the list, and there as long as it is `shown`: as quick as the finger it follows. */
function useSliding(y: number, shown: boolean) {
  const reducedMotion = useReducedMotion();
  return [
    { opacity: shown ? 1 : 0, transform: [{ translateY: y }] },
    reducedMotion ? null : transitionOf('press', ['transform', 'opacity']),
  ];
}

function Line({ y, depth, shown }: LineMark & { shown: boolean }) {
  const theme = useTheme();
  const start = useIndentation(depth);
  const sliding = useSliding(y - theme.sizes.thinBar / 2, shown);
  return (
    <Reanimated.View
      testID={shown ? 'arrange-line' : undefined}
      style={[
        styles.layer,
        {
          top: 0,
          left: theme.spacing.lg + start,
          right: theme.spacing.lg,
          height: theme.sizes.thinBar,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.accent,
        },
        sliding,
      ]}
    />
  );
}

function Frame({ y, height, shown }: FrameMark & { shown: boolean }) {
  const theme = useTheme();
  const sliding = useSliding(y, shown);
  return (
    <Reanimated.View
      testID={shown ? 'arrange-frame' : undefined}
      style={[
        styles.layer,
        styles.frame,
        {
          top: 0,
          height,
          left: theme.spacing.lg,
          right: theme.spacing.lg,
          borderRadius: theme.radius.control,
          borderColor: theme.colors.accent,
          borderWidth: theme.spacing.xxs,
        },
        sliding,
      ]}
    >
      <View style={[styles.tint, { backgroundColor: theme.colors.accent }]} />
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
  },
  wide: {
    left: 0,
    right: 0,
    top: 0,
  },
  frame: {
    overflow: 'hidden',
  },
  // Light enough for the name under it to keep its contrast.
  tint: {
    flex: 1,
    opacity: MAX_TINT,
  },
});
