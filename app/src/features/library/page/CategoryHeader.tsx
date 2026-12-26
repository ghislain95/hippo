import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { InkPattern } from '@/ui/art/InkPattern';
import { categoryPattern } from '@/ui/art/patternOf';
import type { CategoryFill } from '@/ui/colour';
import { useGlide, useLaidOut, type Glide } from '@/ui/motion/scroll';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { useListAround } from '../followedList';

/**
 * The curves of a page (library-tiles design D3): larger than on a tile, they start above the header,
 * under the large title, and are high enough for the highest one. A long pull shows where they start:
 * there they come out of the fill.
 */
const CURVES = { scale: 1.35, above: 200, height: 540, start: 48 };

/**
 * They leave slower than the header (living-library design D3): what they uncover, where they start, is
 * under the strip of the bar by then, or above the window.
 */
const GLIDE: Glide = { share: 0.3, most: 120 };

type Props = {
  /** The category, whose curves it has. */
  id: number;
  colours: CategoryFill;
  /** What it says, under the title. */
  children: ReactNode;
};

/**
 * What opens the page of a category, first in its list: a surface in its colour, which goes under the
 * native bar and its large title and fills all that a pull uncovers, with its curves, and ends with the
 * ink line (library-tiles design D4). Without curves at the accessibility text sizes, where its texts
 * have no limit of height and the curves one. `HeaderStrip` keeps the bar in its colour above it.
 */
export function CategoryHeader({ id, colours: { fill, curves }, children }: Props) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const { opening, distance, bar } = useListAround();
  const place = useLaidOut(bar);
  const glide = useGlide(distance, place, GLIDE);
  const lineUnit = width / INK_LINE.width;

  return (
    <View
      testID="category-header"
      // Its colour ends with the ink line, a little before its own end.
      onLayout={(event) => {
        const { y, height: tall } = event.nativeEvent.layout;
        opening.set(y + tall - (INK_LINE.height - INK_LINE.lowest) * lineUnit);
        place.onLayout(event);
      }}
      // What it says ends where the ink line begins.
      style={{ gap: theme.spacing.sm, paddingBottom: INK_LINE.height * lineUnit }}
    >
      <View
        {...DECORATION}
        testID="category-fill"
        style={[styles.behind, { top: -height, backgroundColor: fill }]}
      />
      {large ? null : (
        <View {...DECORATION} testID="category-curves" style={[styles.behind, styles.curves]}>
          <View style={styles.drawing}>
            <InkPattern {...categoryPattern(id)} on={curves} scale={CURVES.scale} glide={glide} />
          </View>
          <View
            testID="category-curves-start"
            style={[
              styles.start,
              { backgroundImage: `linear-gradient(to bottom, ${fill}, ${fill}00)` },
            ]}
          />
        </View>
      )}
      {children}
      <InkLine />
    </View>
  );
}

const styles = StyleSheet.create({
  behind: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  curves: {
    top: -CURVES.above,
    overflow: 'hidden',
  },
  drawing: {
    height: CURVES.height,
  },
  start: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: CURVES.start,
  },
});
