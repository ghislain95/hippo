import { useMemo } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

import { assetSource } from '@/features/fiche/imageSource';
import { kindIcons } from '@/features/library/itemText';
import { useFailedImage } from '@/features/offline/useFailedImage';
import { InkPattern } from '@/ui/art/InkPattern';
import { categoryFill } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import type { Cover } from './coverOf';

/**
 * Where the picture of an item is shown: a card of Aujourd'hui, or behind what is written on a large
 * one, a row of the Bibliothèque, a card of the review. At the top of a fiche, it follows the
 * scroll: `FicheCover`.
 */
type Place = 'card' | 'behind' | 'row' | 'review';

/** What the picture of an item is drawn from, wherever it stands. */
export type PictureProps = {
  /** The item's: its ink pattern depends on it alone. */
  id: string;
  /** Null for an item without one (`coverOf`). */
  cover: Cover | null;
  /** What the item is: told by the icon shown without the image. */
  kind: keyof typeof kindIcons;
  /** The stored colour of its category; null or absent without one. */
  colour: string | null | undefined;
};

/** The frame on a card of the review: twice as wide as tall; half as tall without a cover. */
const REVIEW_RATIO = 2;
const REVIEW_BAND_RATIO = 4;

/**
 * The cover of an item where it stands, or its ink pattern (RG-147, art-direction design D7). Its
 * frame never depends on the image: nothing moves when it comes, nor when it does not.
 */
export function CoverImage({ place, ...picture }: PictureProps & { place: Place }) {
  const theme = useTheme();
  return (
    <View
      testID="cover"
      {...DECORATIVE}
      style={[styles.frame, frameOf(place, picture.cover !== null, theme)]}
    >
      <CoverPicture
        {...picture}
        large={place === 'review' || place === 'behind'}
        writtenOn={place === 'behind'}
      />
    </View>
  );
}

/** VoiceOver never meets a cover, nor a pattern. */
export const DECORATIVE = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

/**
 * What fills a frame: the colour of the category, the ink pattern of the item and the icon of its
 * kind, then its cover over them. A cover that is not there yet, one that does not load and no cover
 * at all are the same drawing. `large` is for a frame as wide as the screen, or nearly; `writtenOn`
 * for one whose foot carries a text: the icon stands at its top.
 */
export function CoverPicture({
  id,
  cover,
  kind,
  colour,
  large,
  writtenOn = false,
}: PictureProps & { large: boolean; writtenOn?: boolean }) {
  const theme = useTheme();
  const { fill, on } = categoryFill(colour);
  return (
    <View
      style={[
        styles.picture,
        { backgroundColor: fill },
        writtenOn ? { justifyContent: 'flex-start', paddingTop: theme.spacing.lg } : null,
      ]}
    >
      <InkPattern id={id} on={on} scale={large ? 1 : 0.5} />
      <Icon name={kindIcons[kind]} size={large ? 'heading' : 'body'} tintColor={on} />
      {cover === null ? null : <LoadedImage cover={cover} />}
    </View>
  );
}

/** The image, asked with the token and kept by the system's cache; nothing when it did not load. */
function LoadedImage({ cover }: { cover: Cover }) {
  const [failed, onError] = useFailedImage();
  const source = useMemo(() => assetSource(cover.id), [cover.id]);
  return failed ? null : (
    <Image
      testID="cover-image"
      source={source}
      resizeMode="cover"
      onError={onError}
      style={StyleSheet.absoluteFill}
    />
  );
}

function frameOf(place: Place, covered: boolean, theme: Theme): ViewStyle {
  if (place === 'behind') {
    return StyleSheet.absoluteFill;
  }
  const borderRadius = theme.radius.tile;
  if (place === 'review') {
    // Never the ratio of the image: the texts of two cards with a cover start at the same height.
    return { aspectRatio: covered ? REVIEW_RATIO : REVIEW_BAND_RATIO, borderRadius };
  }
  const side = place === 'card' ? theme.sizes.row : theme.sizes.target;
  return { width: side, height: side, borderRadius };
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
  },
  picture: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
