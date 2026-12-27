import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { FOLLOW_ICON } from '@/features/follow/icon';
import { lineText, listTexts } from '@/features/follow/texts';
import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { editionTexts } from './texts';
import { tilesFit } from './tilesFit';

type Props = {
  /** How many events are followed; null without any follow, active or stopped. */
  follows: number | null;
  /** The copy holds another morning than the one shown. */
  others: boolean;
  onOpen: (path: '/follows' | '/editions' | '/news') => void;
};

type Tile = {
  path: Parameters<Props['onOpen']>[0];
  icon: IconName;
  name: string;
  /** What VoiceOver reads, when it is more than the name. */
  label?: string;
  count?: number;
};

/**
 * The ways out of the edition (RG-122, today-pile design D8): the followed events (RG-128), the previous
 * mornings (RG-124) and « Ta veille » (RG-126), as tiles of one height that share the width; one under
 * the other, as rows, where a name does not hold in its tile.
 */
export function EditionTiles({ follows, others, onOpen }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { width, fontScale } = useWindowDimensions();
  const tiles: Tile[] = [
    ...(follows === null
      ? []
      : [
          {
            path: '/follows',
            icon: FOLLOW_ICON,
            name: listTexts.title,
            label: lineText(follows),
            count: follows,
          } as const,
        ]),
    ...(others
      ? [{ path: '/editions', icon: 'newspaper', name: editionTexts.pastMornings } as const]
      : []),
    { path: '/news', icon: 'slider.horizontal.3', name: editionTexts.news },
  ];
  const inLine = !large && tilesFit(tiles.length, width, fontScale);
  return (
    <View
      // Drawn anew when it turns from a line to a column, as the accesses of the shelves (`Shortcuts`):
      // its places would keep the widths of the other.
      key={inLine ? 'line' : 'column'}
      testID="edition-tiles"
      style={{
        flexDirection: inLine ? 'row' : 'column',
        gap: theme.spacing.sm,
        paddingTop: theme.spacing.sm,
      }}
    >
      {tiles.map(({ path, icon, name, label = name, count }) => {
        const drawing = <Icon name={icon} size="body" color="accent" />;
        const number =
          count === undefined ? null : <ThemedText weight="bold">{String(count)}</ThemedText>;
        const written = (
          <ThemedText
            size={inLine ? 'caption' : 'callout'}
            weight="semibold"
            style={inLine ? null : styles.name}
          >
            {name}
          </ThemedText>
        );
        return (
          <Pressable
            key={path}
            testID="edition-tile"
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onOpen(path)}
            raised="row"
            style={({ pressed }) => [
              inLine ? styles.shared : styles.row,
              {
                gap: inLine ? theme.spacing.xs : theme.spacing.sm,
                minHeight: inLine ? theme.sizes.shortcut : theme.sizes.target,
                padding: theme.spacing.md,
                borderRadius: theme.radius.card,
                backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
              },
            ]}
          >
            {inLine ? (
              <>
                <View style={[styles.row, { gap: theme.spacing.xs }]}>
                  {drawing}
                  {number}
                </View>
                {written}
              </>
            ) : (
              <>
                {drawing}
                {written}
                {number}
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shared: {
    flexBasis: 0,
    flexGrow: 1,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  name: {
    flex: 1,
  },
});
