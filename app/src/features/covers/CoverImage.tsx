import { useMemo } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';

import { assetSource } from '@/features/fiche/imageSource';
import { kindIcons } from '@/features/library/itemText';
import { useFailedImage } from '@/features/offline/useFailedImage';
import { Icon } from '@/ui/Icon';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import type { Cover } from './coverOf';

/**
 * Where a cover is shown: a card of Aujourd'hui, a row of the Bibliothèque, the head of a fiche, a card
 * of the review.
 */
type Place = 'card' | 'row' | 'fiche' | 'review';

type Kind = keyof typeof kindIcons;

type Props = {
  /** Null for an item without one (`coverOf`). */
  cover: Cover | null;
  /** What the item is: told by the icon shown without the image. */
  kind: Kind;
  place: Place;
};

/** The tallest frame of a fiche: a taller cover is cut, so that the title still shows. */
const TALLEST_RATIO = 16 / 9;

/** The frame on a card of the review: twice as wide as tall. */
const REVIEW_RATIO = 2;

/**
 * The cover of an item where it stands (RG-147, item-covers design D9). What an item without cover
 * shows there is decided here only: nothing, not even a place.
 */
export function CoverImage({ cover, ...where }: Props) {
  return cover === null ? null : <Framed cover={cover} {...where} />;
}

/**
 * The image, asked with the token and kept by the system's cache. Its frame never depends on it:
 * nothing moves when it comes, nor when it does not. Decorative: VoiceOver never meets it.
 */
function Framed({ cover, kind, place }: Props & { cover: Cover }) {
  const theme = useTheme();
  const [failed, onError] = useFailedImage();
  const source = useMemo(() => assetSource(cover.id), [cover.id]);
  return (
    <View
      testID="cover"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, frameOf(place, cover, theme)]}
    >
      <WithoutImage kind={kind} place={place} />
      {failed ? null : (
        <Image
          testID="cover-image"
          source={source}
          resizeMode="cover"
          onError={onError}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

/** What the frame shows until the image covers it, and when it does not come: only here. */
function WithoutImage({ kind, place }: Pick<Props, 'kind' | 'place'>) {
  return (
    <Icon name={kindIcons[kind]} size={place === 'card' || place === 'row' ? 'body' : 'heading'} />
  );
}

function frameOf(place: Place, cover: Cover, theme: Theme): ViewStyle {
  if (place === 'fiche') {
    return {
      aspectRatio: Math.max(cover.width / cover.height, TALLEST_RATIO),
      borderRadius: theme.radius.card,
      // On the screen itself, whose colour is the one a thumbnail has on its card.
      backgroundColor: theme.colors.surface,
    };
  }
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
