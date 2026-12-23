import { useMemo, type ComponentProps } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

import { assetSource } from '@/features/fiche/imageSource';
import { kindIcons } from '@/features/library/itemText';
import { useFailedImage } from '@/features/offline/useFailedImage';
import { Icon } from '@/ui/Icon';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import type { Cover } from './coverOf';

/**
 * Where a cover is shown: a card of Aujourd'hui, a row of the Bibliothèque, a card of the review. At
 * the top of a fiche, it follows the scroll: `FicheCover`.
 */
type Place = 'card' | 'row' | 'review';

export type Kind = keyof typeof kindIcons;

type Props = {
  /** Null for an item without one (`coverOf`). */
  cover: Cover | null;
  /** What the item is: told by the icon shown without the image. */
  kind: Kind;
  place: Place;
};

/** The frame on a card of the review: twice as wide as tall. */
const REVIEW_RATIO = 2;

/**
 * The cover of an item where it stands (RG-147, item-covers design D9). What an item without cover
 * shows is the same everywhere, `FicheCover` included: nothing, not even a place.
 */
export function CoverImage({ cover, ...where }: Props) {
  return cover === null ? null : <Framed cover={cover} {...where} />;
}

/** Its frame never depends on the image: nothing moves when it comes, nor when it does not. */
function Framed({ cover, kind, place }: Props & { cover: Cover }) {
  const theme = useTheme();
  return (
    <View testID="cover" {...DECORATIVE} style={[styles.frame, frameOf(place, theme)]}>
      <CoverPicture cover={cover} kind={kind} size={place === 'review' ? 'heading' : 'body'} />
    </View>
  );
}

/** VoiceOver never meets a cover. */
export const DECORATIVE = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

/**
 * What a frame holds: the image, asked with the token and kept by the system's cache, over the icon
 * shown until it comes, or when it does not.
 */
export function CoverPicture({
  cover,
  kind,
  size,
}: {
  cover: Cover;
  kind: Kind;
  size: ComponentProps<typeof Icon>['size'];
}) {
  const [failed, onError] = useFailedImage();
  const source = useMemo(() => assetSource(cover.id), [cover.id]);
  return (
    <>
      <Icon name={kindIcons[kind]} size={size} />
      {failed ? null : (
        <Image
          testID="cover-image"
          source={source}
          resizeMode="cover"
          onError={onError}
          style={StyleSheet.absoluteFill}
        />
      )}
    </>
  );
}

function frameOf(place: Place, theme: Theme): ViewStyle {
  if (place === 'review') {
    // The same for every cover, so that the texts of two cards start at the same height.
    return {
      aspectRatio: REVIEW_RATIO,
      borderRadius: theme.radius.tile,
      backgroundColor: theme.colors.background,
    };
  }
  const side = place === 'card' ? theme.sizes.row : theme.sizes.target;
  return {
    width: side,
    height: side,
    borderRadius: theme.radius.tile,
    backgroundColor: theme.colors.background,
  };
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
