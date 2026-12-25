import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from './theme/useTheme';

type Props = {
  /** Whole, from 0 to 100. */
  percent: number;
  colour: string;
  /** Its width, in points. */
  size: number;
  /** What is drawn in it, in its middle. */
  children?: ReactNode;
};

/**
 * A progress as a ring, from the top and clockwise, silent for VoiceOver as `ProgressBar`: the control
 * that has it says it. Two halves of the ring, each behind a mask of its own side, turn into sight one
 * after the other: a transform, no drawing library (glass-bars design D4).
 */
export function ProgressRing({ percent, colour, size, children }: Props) {
  const theme = useTheme();
  // Two halves of whole points: a gap would be seen between them.
  const half = Math.round(size / 2);
  const ring = {
    width: 2 * half,
    height: 2 * half,
    borderRadius: half,
    borderWidth: theme.sizes.thinBar,
  };
  const turn = (percent / 100) * 360;
  return (
    <View
      testID="progress-ring"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={[styles.ring, { width: 2 * half, height: 2 * half }]}
    >
      <View
        testID="ring-track"
        style={[styles.placed, styles.track, ring, { borderColor: theme.colors.textMuted }]}
      />
      <Half side="right" half={half} turn={Math.min(turn, 180)}>
        <View testID="ring-arc" style={[ring, { borderColor: colour }]} />
      </Half>
      <Half side="left" half={half} turn={Math.max(turn - 180, 0)}>
        <View testID="ring-arc" style={[ring, { borderColor: colour }]} />
      </Half>
      {children}
    </View>
  );
}

type HalfProps = { side: 'left' | 'right'; half: number; turn: number; children: ReactNode };

/** One side of the ring: at rest its half is on the other side, behind the mask, and turns into it. */
function Half({ side, half, turn, children }: HalfProps) {
  const right = side === 'right';
  return (
    <View style={[styles.mask, { left: right ? half : 0, width: half, height: 2 * half }]}>
      <View
        testID={`ring-${side}`}
        style={[
          styles.placed,
          {
            left: right ? -half : 0,
            width: 2 * half,
            height: 2 * half,
            transform: [{ rotate: `${turn}deg` }],
          },
        ]}
      >
        <View style={[styles.mask, { left: right ? 0 : half, width: half, height: 2 * half }]}>
          <View style={[styles.placed, { left: right ? 0 : -half }]}>{children}</View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  placed: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  /** Halfway between the glass under it and the arc: `border` is not seen on dark glass. */
  track: {
    opacity: 0.5,
  },
  mask: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
});
