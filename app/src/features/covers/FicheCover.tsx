import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';

import { useParallax, useStretch, type ScrollDistance } from '@/ui/motion/scroll';
import { useTheme } from '@/ui/theme/useTheme';

import { CoverPicture, DECORATIVE, type Kind } from './CoverImage';
import type { Cover } from './coverOf';

/** The tallest frame: a taller cover is cut, so that the title still shows. */
const TALLEST_RATIO = 16 / 9;

/** How much slower than the text the picture leaves. */
const SLOWER_BY = 0.25;

type Props = {
  /** Null for an item without one: nothing, not even a place. */
  cover: Cover | null;
  kind: Kind;
  /** How far the fiche is from its top. */
  position: ScrollDistance;
  /** The margins of the fiche, that it goes over: at its sides and above. */
  bleed: number;
  /** Whether it grows when the fiche is pulled down. */
  stretches: boolean;
};

/**
 * The cover at the top of a fiche (RG-147, fiche-redesign design D6): as wide as the screen. Pulled, it
 * fills what is opened above it; scrolled, its picture leaves slower than the text, in its frame. By
 * transforms alone: the place of what is below never depends on it, nor on the image (RG-76).
 */
export function FicheCover({ cover, ...where }: Props) {
  return cover === null ? null : <Framed cover={cover} {...where} />;
}

function Framed({ cover, kind, position, bleed, stretches }: Props & { cover: Cover }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const aspectRatio = Math.max(cover.width / cover.height, TALLEST_RATIO);
  const stretch = useStretch(position, width / aspectRatio);
  const slower = useParallax(position, SLOWER_BY);
  return (
    <Animated.View
      testID="cover"
      {...DECORATIVE}
      style={[
        styles.frame,
        {
          aspectRatio,
          marginTop: -bleed,
          marginHorizontal: -bleed,
        },
        stretches ? stretch : null,
      ]}
    >
      <Animated.View
        testID="cover-picture"
        style={[
          styles.picture,
          // On the screen itself, whose colour is the one a thumbnail has on its card. It leaves with
          // the picture: on the frame, it was a band above it, seen through the native bar.
          { backgroundColor: theme.colors.surface },
          slower,
        ]}
      >
        <CoverPicture cover={cover} kind={kind} size="heading" />
      </Animated.View>
    </Animated.View>
  );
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
