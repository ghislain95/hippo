import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { WrittenCover } from '@/features/covers/WrittenCover';
import type { LibraryEntry } from '@/features/offline/queries';
import { Icon, type IconName } from '@/ui/Icon';
import { ON_PICTURE } from '@/ui/onPicture';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  entry: LibraryEntry;
  /** The size of its title, and how tall its picture is. */
  size: keyof typeof PICTURE_HEIGHT;
  /** Why the item is here, over its title. */
  overline?: { icon: IconName; text: string };
  /** The picture fades in, for a card already on the screen that becomes large. */
  appears?: boolean;
  /** The foot, on the surface of the theme: nothing to press in it. */
  children: ReactNode;
};

/**
 * The least height of the picture, by the size of the title. Three lines of the smaller one hold in it,
 * so that the next item to lead moves nothing.
 */
const PICTURE_HEIGHT = { subheading: 208, body: 160 };

/**
 * What a large card of Aujourd'hui draws (today-scene design D7): the cover of its item, which
 * carries its title, then its foot. It says nothing of how the card is touched, nor of its frame.
 */
export function CoverCard({ entry, size, overline, appears, children }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  return (
    <>
      <WrittenCover
        entry={entry}
        size={size}
        minHeight={PICTURE_HEIGHT[size]}
        appears={appears}
        above={
          overline === undefined ? null : (
            <View style={[styles.row, { gap: theme.spacing.sm }]}>
              <Icon
                name={overline.icon}
                color="accent"
                tintColor={accessibilitySize ? undefined : ON_PICTURE}
              />
              <ThemedText
                size="caption"
                weight="semibold"
                color="accent"
                style={[styles.shrink, accessibilitySize ? null : styles.onPicture]}
              >
                {overline.text}
              </ThemedText>
            </View>
          )
        }
      />
      <View style={{ gap: theme.spacing.sm, padding: theme.spacing.lg }}>{children}</View>
    </>
  );
}

const styles = StyleSheet.create({
  onPicture: {
    color: ON_PICTURE,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  shrink: {
    flexShrink: 1,
  },
});
