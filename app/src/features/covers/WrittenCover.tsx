import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/features/offline/queries';
import { INK, INK_FADE, ON_PICTURE } from '@/ui/onPicture';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { CoverImage } from './CoverImage';
import { coverOf } from './coverOf';

type Props = {
  entry: LibraryEntry;
  /** The size of its title. */
  size: 'subheading' | 'body';
  /** The least height of the picture: it grows with what is written on it. */
  minHeight: number;
  /** Over the title: in `ON_PICTURE`, but at the accessibility sizes, where it is on the card. */
  above?: ReactNode;
};

/** The most lines of the title at the standard text sizes, as on every card; it is whole in the label. */
const TITLE_LINES = 3;

/** How far above the text its ink starts to show: the icon of a pattern stands there. */
const FADE_HEIGHT = 56;

/**
 * The cover of an item with its title written on it (today-scene design D7, dive design D3), at the top
 * of a card. At the accessibility sizes, no picture: the same words on the card, nothing under them.
 */
export function WrittenCover({ entry, size, minHeight, above }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const { summary, category } = entry;
  const padding = theme.spacing.lg;

  const written = (
    <>
      {above}
      <Title
        size={accessibilitySize ? 'body' : size}
        numberOfLines={accessibilitySize ? undefined : TITLE_LINES}
        style={accessibilitySize ? null : styles.onPicture}
      >
        {summary.title}
      </Title>
    </>
  );

  if (accessibilitySize) {
    return <View style={{ gap: theme.spacing.xs, padding, paddingBottom: 0 }}>{written}</View>;
  }

  return (
    <View testID="cover-card-picture" style={[styles.picture, { minHeight }]}>
      <CoverImage
        id={summary.id}
        cover={coverOf(summary)}
        kind={summary.kind}
        colour={category?.color}
        place="behind"
      />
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
});
