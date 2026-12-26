import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/ui/CategoryIcon';
import { categoryColour } from '@/ui/colour';
import { Arrival } from '@/ui/motion/Arrival';
import { Dimmed } from '@/ui/motion/Dimmed';
import { Grown } from '@/ui/motion/Grown';
import { InkSpread } from '@/ui/motion/InkSpread';
import { LANDS_MS } from '@/ui/motion/movements';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { Slide } from '@/ui/motion/Slide';
import { Swell } from '@/ui/motion/Swell';
import { useTheme } from '@/ui/theme/useTheme';

import { acrossOf, type DockTile } from './dock';

type Props = {
  tiles: readonly DockTile[];
  /** The side of a tile, and the height of the row, in points: a card knows where to go from it. */
  size: number;
  /** From the bottom of the screen. */
  bottom: number;
  /** How much lower it goes, once the buttons under it are gone. */
  lowered: number;
  /** The category where the card under the finger would go, let go now; null without any. */
  aimed: number | null;
  /** How many cards were passed. */
  front: number;
};

/**
 * Under the cards, the root categories that received one, each with how many (RG-148, review-deck design
 * D10, filing-sheet design D8): where a card passed goes. A category comes with its first card, or as a
 * finger is about to send it one, and the others make room for it. It has no ground of its own but that
 * of each tile: the page fades behind it (`PageFade`). The tile a card would go to stands out from the
 * others, a little larger; their numbers stay legible. As a card lands, the ink of its category spreads
 * in its tile and its number rolls (living-review design D6). A picture: silent for VoiceOver and never
 * touched, the cards say it all.
 */
export function CategoryDock({ tiles, size, bottom, lowered, aimed, front }: Props) {
  const theme = useTheme();
  /** How many cards were passed when it was last drawn; null the first time. */
  const before = useRef<number | null>(null);
  useEffect(() => {
    before.current = front;
  }, [front]);
  // What is in it when it is first drawn does not come: a review started again, or back from the list.
  const wasDrawn = () => before.current !== null;
  /**
   * A card has just been passed: what comes then is where it flies. A category that comes back to the
   * row, for a finger or in the place of another, does not wait for anything.
   */
  const receives = () => before.current !== null && front > before.current;
  return (
    <Slide
      testID="category-dock"
      down={lowered}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.dock, { bottom, height: size }]}
    >
      {tiles.map(({ id, display_icon: icon, display_color: colour, passed }, index) => (
        <Slide
          key={id}
          testID={`dock-tile:${id}`}
          across={acrossOf(index, { count: tiles.length, size })}
          style={[styles.tile, { width: size, marginLeft: -size / 2 }]}
        >
          <Arrival testID="dock-arrival" plays={wasDrawn} lands={receives} style={styles.fill}>
            <Swell
              testID="dock-swell"
              count={passed}
              style={[styles.fill, { padding: theme.spacing.xxs }]}
            >
              <Grown
                testID="dock-plate"
                grown={id === aimed}
                style={[
                  styles.plate,
                  {
                    gap: theme.spacing.xxs,
                    borderRadius: theme.radius.control,
                    borderColor: id === aimed ? theme.colors.accent : theme.colors.background,
                    backgroundColor: id === aimed ? theme.colors.surface : theme.colors.background,
                  },
                ]}
              >
                {/* Not under a number that fades: it would lose its contrast. */}
                {aimed === null || id === aimed ? (
                  <InkSpread
                    count={passed}
                    lands={receives}
                    colour={categoryColour(colour, theme.scheme, theme.colors.accent)}
                    size={size}
                    corner={theme.radius.control - PLATE_EDGE}
                  />
                ) : null}
                <Dimmed testID="dock-icon" dimmed={aimed !== null && id !== aimed}>
                  <CategoryIcon icon={icon} colour={colour} depth={0} />
                </Dimmed>
                <View style={styles.count}>
                  <RollingNumber
                    testID="dock-count"
                    value={passed}
                    wait={LANDS_MS}
                    size="caption"
                    weight="semibold"
                    color={aimed === null || id === aimed ? 'text' : 'textMuted'}
                    style={styles.figures}
                  />
                </View>
              </Grown>
            </Swell>
          </Arrival>
        </Slide>
      ))}
    </Slide>
  );
}

/** The edge of a tile, in points: that of the one a card would go to is seen. */
const PLATE_EDGE = 2;

const styles = StyleSheet.create({
  dock: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
  // In the middle of the row, then `across` from there: its place is the one the cards go to.
  tile: {
    bottom: 0,
    left: '50%',
    position: 'absolute',
    top: 0,
  },
  fill: {
    flexGrow: 1,
  },
  plate: {
    alignItems: 'center',
    borderWidth: PLATE_EDGE,
    flexGrow: 1,
    justifyContent: 'center',
  },
  // The width of the plate: a number that loses a digit still has its room while it rolls.
  count: {
    alignSelf: 'stretch',
  },
  figures: {
    textAlign: 'center',
  },
});
