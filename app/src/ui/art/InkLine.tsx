import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';

import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { DECORATION } from './decoration';

const under: ImageRequireSource = require('../../../assets/art/ink-line-below.png');
const stroke: ImageRequireSource = require('../../../assets/art/ink-line-stroke.png');

type Props = {
  /** What the surface ends on: the page, unless said. */
  below?: ColorName;
};

/**
 * The line drawn by hand that ends a surface of colour or an image: it goes last in it, and covers its
 * last points, some 45 on an iPhone. If the surface cuts what goes past it, put the line outside.
 */
export function InkLine({ below = 'background' }: Props) {
  const { colors } = useTheme();
  return (
    <View {...DECORATION} testID="ink-line" style={styles.line}>
      <Image
        testID="ink-line-below"
        source={under}
        resizeMode="stretch"
        style={[styles.mask, { tintColor: colors[below] }]}
      />
      <Image
        testID="ink-line-stroke"
        source={stroke}
        resizeMode="stretch"
        style={[styles.mask, { tintColor: colors.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    // One point past the edge: a height that is not whole would let the surface show under it.
    bottom: -1,
    aspectRatio: 440 / 52,
  },
  mask: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
});
