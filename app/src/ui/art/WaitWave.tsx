import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated from 'react-native-reanimated';

import { runOf, shimmerOf } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DECORATION } from './decoration';

const large: ImageRequireSource = require('../../../assets/art/wait-wave.png');
const small: ImageRequireSource = require('../../../assets/art/wait-wave-small.png');

/** The two drawings, in points (`app/art/wait-wave.svg`, `wait-wave-small.svg`): no higher than a line. */
export const WAIT_WAVES = {
  small: { source: small, width: 26, height: 10 },
  large: { source: large, width: 56, height: 20 },
} as const;

/** The part of the swell that the ink covers as it runs, and how light the rest of it is. */
const [SHARE, FAINT] = [0.45, 0.28];

/** With reduced motion, how the swell fades and comes back: each way, in ms. */
const BREATHES = {
  from: { opacity: 1 },
  to: { opacity: FAINT },
  duration: 900,
  phase: 0,
  plays: true,
} as const;

type Props = {
  /** `small` in a line or a button, `large` on a whole screen. */
  size?: keyof typeof WAIT_WAVES;
  /** That of the text it is with. */
  colour: string;
  /** What VoiceOver reads, as a progress, where nothing beside it says the wait; silent without. */
  label?: string;
  testID?: string;
};

/**
 * The one sign of a wait (bare-screens design D1): a stroke of ink that runs along a swell. It does not rest
 * after a minute as a decoration does: it says that something is still running, and leaves with it.
 */
export function WaitWave({ size = 'small', colour, label, testID = 'wait-wave' }: Props) {
  const reducedMotion = useReducedMotion();
  const { source, width, height } = WAIT_WAVES[size];
  const read =
    label === undefined
      ? DECORATION
      : ({
          accessible: true,
          accessibilityRole: 'progressbar',
          accessibilityLabel: label,
          accessibilityState: { busy: true },
        } as const);
  const swell = <Image source={source} style={{ width, height, tintColor: colour }} />;
  return (
    <View {...read} testID={testID} style={{ width, height }}>
      {reducedMotion ? (
        <Animated.View testID="wait-breath" style={shimmerOf(BREATHES)}>
          {swell}
        </Animated.View>
      ) : (
        <>
          <View style={styles.faint}>{swell}</View>
          <Ink width={width}>{swell}</Ink>
        </>
      )}
    </View>
  );
}

function Ink({ width, children }: { width: number; children: ReactNode }) {
  // Decided once: another animation given later would start again.
  const [{ frame, content }] = useState(() => runOf(width, SHARE));
  return (
    <Animated.View testID="wait-frame" style={[styles.ink, { width: SHARE * width }, frame]}>
      <Animated.View testID="wait-ink" style={content}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  faint: {
    opacity: FAINT,
  },
  ink: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
});
