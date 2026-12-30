import { useState } from 'react';
import { StyleSheet, View, type TextLayoutEvent } from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { Unrolled } from '@/ui/motion/Unrolled';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

/** The stroke, and how far it goes past each end of its line (points). */
const STROKE = { height: 2.4, past: 3 };

type Line = TextLayoutEvent['nativeEvent']['lines'][number];

type Props = {
  name: string;
  struck: boolean;
};

/**
 * The name of a row of the list, struck with ink once it is taken (bare-screens design D3): a stroke for
 * each line of it, drawn from the left, and taken back. Struck when it is first drawn, it is simply so. For
 * the eye: the row says its state.
 */
export function StruckName({ name, struck }: Props) {
  const { colors, radius } = useTheme();
  const [lines, setLines] = useState<readonly Line[]>([]);
  return (
    <View>
      <ThemedText
        color={struck ? 'textMuted' : 'text'}
        onTextLayout={({ nativeEvent }) => setLines(nativeEvent.lines)}
      >
        {name}
      </ThemedText>
      <View {...DECORATION} style={StyleSheet.absoluteFill}>
        {lines.map(({ x, y, width, ascender, xHeight }, index) => (
          <View
            key={index}
            testID="name-stroke"
            style={[
              styles.stroke,
              // Through the middle of its small letters.
              { left: x - STROKE.past, top: y + ascender - (xHeight + STROKE.height) / 2 },
            ]}
          >
            <Unrolled there={struck}>
              <View
                style={{
                  width: width + 2 * STROKE.past,
                  height: STROKE.height,
                  borderRadius: radius.pill,
                  backgroundColor: colors.accent,
                }}
              />
            </Unrolled>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stroke: {
    position: 'absolute',
  },
});
