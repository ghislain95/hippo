import { useMemo, type ComponentProps } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { assetSource } from '@/features/fiche/imageSource';
import { kindIcons } from '@/features/library/itemText';
import { useFailedImage } from '@/features/offline/useFailedImage';
import { InkPattern } from '@/ui/art/InkPattern';
import { categoryFill } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useHeldGlide, useHold, type Hold } from '@/ui/motion/held';
import { HeldLight } from '@/ui/motion/HeldLight';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import type { Cover } from './coverOf';
import { useImageArrival } from './useImageArrival';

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
 * frame never depends on the image: nothing moves when it comes, nor when it does not. On a card of the
 * review, it answers the finger that holds the card (living-review design D2).
 */
export function CoverImage({ place, ...picture }: PictureProps & { place: Place }) {
  const theme = useTheme();
  const hold = useHold();
  const drawn = {
    ...picture,
    large: place === 'review' || place === 'behind',
    writtenOn: place === 'behind',
  };
  return (
    <View
      testID="cover"
      {...DECORATIVE}
      style={[styles.frame, frameOf(place, picture.cover !== null, theme)]}
    >
      {hold === null ? <CoverPicture {...drawn} /> : <HeldPicture hold={hold} {...drawn} />}
    </View>
  );
}

/** The picture of a card that a finger holds: its curves slide against the drag, under a light. */
function HeldPicture({ hold, ...picture }: DrawnProps & { hold: Hold }) {
  return (
    <>
      <CoverPicture {...picture} glide={useHeldGlide(hold)} />
      <HeldLight hold={hold} />
    </>
  );
}

/** VoiceOver never meets a cover, nor a pattern. */
export const DECORATIVE = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

type DrawnProps = PictureProps & {
  large: boolean;
  writtenOn?: boolean;
  glide?: ComponentProps<typeof InkPattern>['glide'];
};

/**
 * What fills a frame: the colour of the category, the ink pattern of the item and the icon of its
 * kind, then its cover over them. A cover that is not there yet, one that does not load and no cover
 * at all are the same drawing. `large` is for a frame as wide as the screen, or nearly; `writtenOn`
 * for one whose foot carries a text: the icon stands at its top. `glide` moves the curves alone.
 */
export function CoverPicture({
  id,
  cover,
  kind,
  colour,
  large,
  writtenOn = false,
  glide,
}: DrawnProps) {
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
      <InkPattern id={id} on={on} scale={large ? 1 : 0.5} glide={glide} />
      <Icon name={kindIcons[kind]} size={large ? 'heading' : 'body'} tintColor={on} />
      {cover === null ? null : <LoadedImage key={cover.id} cover={cover} />}
    </View>
  );
}

/** The image, asked with the token and kept by the system's cache; nothing when it did not load. */
function LoadedImage({ cover }: { cover: Cover }) {
  const [failed, onError] = useFailedImage();
  const source = useMemo(() => assetSource(cover.id), [cover.id]);
  const { onLoad, style } = useImageArrival(cover.id);
  return failed ? null : (
    <Animated.Image
      testID="cover-image"
      source={source}
      resizeMode="cover"
      onLoad={onLoad}
      onError={onError}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}

function frameOf(place: Place, covered: boolean, theme: Theme): ViewStyle {
  if (place === 'behind') {
    return StyleSheet.absoluteFill;
  }
  const shape = {
    borderRadius: theme.radius.tile,
    // It is on a surface that its picture may have the colour of: a white page, on a white row.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  };
  if (place === 'review') {
    // Never the ratio of the image: the texts of two cards with a cover start at the same height.
    return { ...shape, aspectRatio: covered ? REVIEW_RATIO : REVIEW_BAND_RATIO };
  }
  const side = place === 'card' ? theme.sizes.row : theme.sizes.target;
  return { ...shape, width: side, height: side };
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
