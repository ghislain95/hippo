import { StyleSheet, View } from 'react-native';

import { mix } from '@/ui/colour';

import { DECORATION } from './decoration';
import type { MoonPhase } from './moonPhase';

/** How much lighter than the sky its dark side is: seen, and no more. */
const DARK_SIDE = 0.1;

type Props = {
  phase: MoonPhase;
  /** Across, in points. */
  size: number;
  /** What it is lit in. */
  colour: string;
  /** The sky right behind it. */
  sky: string;
  /** Of its lit half. */
  testID?: string;
};

/**
 * The moon in its phase (sea-fantasies design D5), lit on the right while it grows, as seen from France: a
 * dark disc, its lit half, and an ellipse over them, lit or dark, as wide as the cosine of the angle. Each
 * is a disc of the same size, clipped or narrowed, so that their edges are the same: none shows around
 * another. Opaque: the stars behind it are hidden.
 */
export function Moon({ phase, size, colour, sky, testID = 'moon-lit' }: Props) {
  const { lit, grows, name } = phase;
  const dark = mix(sky, colour, DARK_SIDE);
  const disc = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View {...DECORATION} testID="moon" style={{ width: size, height: size }}>
      <View testID="moon-disc" style={[styles.part, disc, { backgroundColor: dark }]} />
      {/* A new moon has none: what is left would only be a thread around it. */}
      {name === 'Nouvelle lune' ? null : (
        <>
          <View
            testID="moon-half"
            style={[
              styles.half,
              { width: size / 2, height: size },
              grows ? { right: 0 } : { left: 0 },
            ]}
          >
            <View
              testID={testID}
              style={[styles.part, disc, { left: grows ? -size / 2 : 0, backgroundColor: colour }]}
            />
          </View>
          <View
            testID="moon-ellipse"
            style={[
              styles.part,
              disc,
              {
                backgroundColor: lit > 0.5 ? colour : dark,
                transform: [{ scaleX: Math.abs(2 * lit - 1) }],
              },
            ]}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  part: {
    left: 0,
    position: 'absolute',
    top: 0,
  },
  half: {
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
  },
});
