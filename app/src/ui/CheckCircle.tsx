import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { contrast } from './colour';
import { Icon, type IconName } from './Icon';
import { Unrolled } from './motion/Unrolled';
import { useTurned } from './motion/useTurned';
import { useTheme } from './theme/useTheme';

type Props = {
  checked: boolean;
  /** The accent, or the colour of a category (`categoryColour`). */
  colour?: string;
  /** What it holds while it is not ticked, when a touch on it alone ticks it: a plus. */
  empty?: IconName;
};

/** The least contrast of the check mark on its circle, as of any drawing (WCAG 1.4.11). */
const MARK_CONTRAST = 3;

/**
 * The circle of a row to tick: an ingredient, a line of the shopping list, a category of an item.
 * Its row says the state. Ticked, a disc of ink grows in it and its check is drawn; both go back
 * (fluid-changes design D4).
 */
export function CheckCircle({ checked, colour, empty }: Props) {
  const theme = useTheme();
  const fill = colour ?? theme.colors.accent;
  // A colour chosen outside the palette may be as light as the mark.
  const mark = contrast(theme.onAccent, fill) >= MARK_CONTRAST ? theme.onAccent : theme.colors.text;
  const ring = colour ?? theme.colors.textMuted;
  const { part, moves } = useTurned(checked, 'turn');
  /** At rest, it is filled itself: no disc, whose edge would be seen along its own. */
  const full = checked && !moves;
  return (
    <View
      testID="check-circle"
      style={[
        styles.circle,
        {
          // The size of a step's circled number (`StepNumber`): one circle size per fiche.
          width: theme.sizes.swatch,
          height: theme.sizes.swatch,
          borderRadius: theme.radius.pill,
          borderColor: full ? fill : ring,
          backgroundColor: full ? fill : 'transparent',
        },
      ]}
    >
      {/* `fixed`, as the circle: a larger mark would cross it. */}
      {empty === undefined || full ? null : (
        <View style={[StyleSheet.absoluteFill, styles.middle]}>
          <Icon name={empty} size="callout" tintColor={ring} fixed />
        </View>
      )}
      {moves ? <Disc part={part} colour={fill} /> : null}
      <View>
        <Unrolled there={checked}>
          {checked || moves ? (
            <Icon name="checkmark" size="callout" tintColor={mark} fixed />
          ) : null}
        </Unrolled>
      </View>
    </View>
  );
}

/** The ink that fills the circle from its middle, over its ring too. */
function Disc({ part, colour }: { part: SharedValue<number>; colour: string }) {
  const theme = useTheme();
  const growing = useAnimatedStyle(() => ({ transform: [{ scale: part.get() }] }));
  return (
    <Animated.View
      testID="check-disc"
      style={[styles.disc, { borderRadius: theme.radius.pill, backgroundColor: colour }, growing]}
    />
  );
}

/** As `StepNumber`'s ring: the theme has no token for a line's width. */
const RING = 1.5;

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: RING,
  },
  middle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    position: 'absolute',
    top: -RING,
    right: -RING,
    bottom: -RING,
    left: -RING,
  },
});
