import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { CoverImage } from '@/features/covers/CoverImage';
import { coverOf } from '@/features/covers/coverOf';
import type { LibraryEntry } from '@/features/offline/queries';
import { Icon, type IconName } from '@/ui/Icon';
import { entranceOf } from '@/ui/motion/movements';
import { INK, INK_FADE, ON_PICTURE } from '@/ui/onPicture';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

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
 * The least height of the picture, by the size of the title: it grows with what is written on it. Three
 * lines of the smaller one hold in it, so that the next item to lead moves nothing.
 */
const PICTURE_HEIGHT = { subheading: 208, body: 160 };

/** The most lines of the title at the standard text sizes, as on every card; it is whole in the label. */
const TITLE_LINES = 3;

/** How far above the text its ink starts to show: the icon of a pattern stands there. */
const FADE_HEIGHT = 56;

/** Its opacity alone: what is written on it is there at once, readable on its ink. */
const APPEARS = entranceOf('content', 0, true);

/**
 * What a large card of Aujourd'hui draws (today-scene design D7): the cover of its item, which
 * carries its title, then its foot. It says nothing of how the card is touched, nor of its frame. At
 * the accessibility sizes, no picture: the same words on the card.
 */
export function CoverCard({ entry, size, overline, appears = false, children }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const { summary, category } = entry;
  const padding = theme.spacing.lg;

  const written = (
    <>
      {overline === undefined ? null : (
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
      )}
      <Title
        size={accessibilitySize ? 'body' : size}
        numberOfLines={accessibilitySize ? undefined : TITLE_LINES}
        style={accessibilitySize ? null : styles.onPicture}
      >
        {summary.title}
      </Title>
    </>
  );

  const picture = (
    <CoverImage
      id={summary.id}
      cover={coverOf(summary)}
      kind={summary.kind}
      colour={category?.color}
      place="behind"
    />
  );

  return (
    <>
      {accessibilitySize ? (
        <View style={{ gap: theme.spacing.xs, padding, paddingBottom: 0 }}>{written}</View>
      ) : (
        <View
          testID="cover-card-picture"
          style={[styles.picture, { minHeight: PICTURE_HEIGHT[size] }]}
        >
          {appears ? (
            <Animated.View testID="cover-card-appears" style={[StyleSheet.absoluteFill, APPEARS]}>
              {picture}
            </Animated.View>
          ) : (
            picture
          )}
          <View testID="cover-card-fade" style={styles.fade} />
          <View
            style={[
              styles.ink,
              { gap: theme.spacing.xs, paddingHorizontal: padding, paddingBottom: padding },
            ]}
          >
            {written}
          </View>
        </View>
      )}
      <View style={{ gap: theme.spacing.sm, padding }}>{children}</View>
    </>
  );
}

const styles = StyleSheet.create({
  picture: {
    justifyContent: 'flex-end',
  },
  fade: {
    backgroundImage: INK_FADE,
    height: FADE_HEIGHT,
  },
  ink: {
    backgroundColor: INK,
  },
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
