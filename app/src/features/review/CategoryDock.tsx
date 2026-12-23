import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/ui/CategoryIcon';
import { Dimmed } from '@/ui/motion/Dimmed';
import { Slide } from '@/ui/motion/Slide';
import { Swell } from '@/ui/motion/Swell';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { DockTile } from './dock';

type Props = {
  tiles: readonly DockTile[];
  /** The side of a tile, and the height of the row, in points: a card knows where to go from it. */
  size: number;
  /** From the bottom of the screen. */
  bottom: number;
  /** How much lower it goes, once the buttons under it are gone. */
  lowered: number;
  /** The tile where the card under the finger would go, let go now; null without any. */
  aimed: number | null;
};

/**
 * Under the cards, the root categories this review files items in, each with how many of its cards
 * were passed (RG-148, review-deck design D10): where a card passed goes, behind the edge of the row as
 * into a drawer. The tile it would go to stands out from the others, whose numbers stay legible. A
 * picture: silent for VoiceOver and never touched, the cards say it all.
 */
export function CategoryDock({ tiles, size, bottom, lowered, aimed }: Props) {
  const theme = useTheme();
  return (
    <Slide
      testID="category-dock"
      down={lowered}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.dock,
        {
          bottom,
          height: size,
          borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.background,
        },
      ]}
    >
      {tiles.map(({ id, display_icon: icon, display_color: colour, passed }) => (
        <Swell
          key={id}
          testID={`dock-tile:${id}`}
          count={passed}
          style={[styles.tile, { width: size, padding: theme.spacing.xxs }]}
        >
          <View
            testID="dock-plate"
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
            <Dimmed testID="dock-icon" dimmed={aimed !== null && id !== aimed}>
              <CategoryIcon icon={icon} colour={colour} depth={0} />
            </Dimmed>
            <ThemedText
              size="caption"
              weight="semibold"
              color={id === aimed || (aimed === null && passed > 0) ? 'text' : 'textMuted'}
              style={styles.count}
            >
              {passed}
            </ThemedText>
          </View>
        </Swell>
      ))}
    </Slide>
  );
}

const styles = StyleSheet.create({
  dock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  tile: {
    alignItems: 'stretch',
  },
  plate: {
    alignItems: 'center',
    borderWidth: 2,
    flexGrow: 1,
    justifyContent: 'center',
  },
  count: {
    fontVariant: ['tabular-nums'],
  },
});
