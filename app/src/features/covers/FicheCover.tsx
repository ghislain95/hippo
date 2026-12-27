import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { InkLine } from '@/ui/art/InkLine';
import { useParallax, useStretch, type ScrollDistance } from '@/ui/motion/scroll';
import { useCoverLeaving } from '@/ui/motion/useCoverLeaving';
import tokens from '@/ui/theme/tokens.json';

import { CoverPicture, DECORATIVE, type PictureProps } from './CoverImage';

/** The tallest frame: a taller cover is cut, so that the title still shows. */
const TALLEST_RATIO = 16 / 9;
/** The frame without a cover, lower: a pattern says nothing that the title does not. */
const BAND_RATIO = 5 / 2;

/** How much slower than the text the picture leaves. */
const SLOWER_BY = 0.25;

type Props = PictureProps & {
  /** How far the fiche is from its top. */
  position: ScrollDistance;
  /** The margins of the fiche, that it goes over: at its sides and above. */
  bleed: number;
  /** Whether it grows when the fiche is pulled down. */
  stretches: boolean;
};

/**
 * The cover at the top of a fiche, or the ink pattern of its item (RG-147, fiche-redesign design D6,
 * art-direction design D7): as wide as the screen, and ended by the ink line. Pulled, it fills what is
 * opened above it; scrolled, its picture leaves slower than the text, behind the line, and darkens; the
 * curves of a pattern leave slower still (living-fiche design D6). By transforms and an opacity alone: the
 * place of what is below never depends on it, nor on the image (RG-76).
 */
export function FicheCover({ position, bleed, stretches, ...picture }: Props) {
  const { width } = useWindowDimensions();
  const { cover } = picture;
  const ratio = cover === null ? BAND_RATIO : Math.max(cover.width / cover.height, TALLEST_RATIO);
  const height = width / ratio;
  const stretch = useStretch(position, height);
  const slower = useParallax(position, SLOWER_BY);
  const { shade, glide } = useCoverLeaving(position, height);
  return (
    // A height, not `aspectRatio`: beside the margin above, Yoga made the frame 40 points wider than the
    // screen, and the icon stood off its middle.
    <View
      testID="cover"
      {...DECORATIVE}
      style={{ height, marginTop: -bleed, marginHorizontal: -bleed }}
    >
      <Animated.View testID="cover-frame" style={[styles.frame, stretches ? stretch : null]}>
        {/* Its colour leaves with it: on the frame, it was a band above it, seen through the bar. */}
        <Animated.View testID="cover-picture" style={[StyleSheet.absoluteFill, slower]}>
          <CoverPicture {...picture} large glide={cover === null ? glide : undefined} />
        </Animated.View>
        <Animated.View testID="cover-shade" style={[styles.shade, shade]} />
      </Animated.View>
      {/* Out of the frame, which would cut it and make it grow. */}
      <InkLine />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  /** The night of the app, in both themes: over a picture, not over the page. */
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: tokens.colors.dark.background,
  },
});
