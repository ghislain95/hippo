import type { Ref } from 'react';
import { StyleSheet, TextInput, View, type TextStyle, type ViewInstance } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { entranceOf } from '@/ui/motion/movements';
import { useShadow } from '@/ui/relief';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { cardTopOf, type Frame } from './place';

/** What the card is around its text, in points: as wide as the page, it stays off the edges of the screen. */
export const AROUND = { x: 8, y: 7 };

/** How much larger it is once lifted, and by how many points at most on each side. */
const LIFTED = { scale: 1.02, side: 2 };

export type PassageField = {
  /** What VoiceOver calls it. */
  label: string;
  value: string;
  /** As many characters at most. */
  max: number;
  onChange: (words: string) => void;
  /** The return key: these words are kept, on one line. */
  onSubmit: (words: string) => void;
};

type Props = {
  ref: Ref<ViewInstance>;
  from: Frame;
  home: Frame;
  text: string;
  /** How the fiche draws it. */
  style: TextStyle;
  /** Its words have just taken the place of others: they come in. */
  arrives: boolean;
  /** Null while it is only lifted. */
  field: PassageField | null;
  /** From 0, at its place in the fiche, to 1, lifted: for its place and its size. */
  raised: SharedValue<number>;
  /** The same for what fades: its ground and its shadow. */
  shown: SharedValue<number>;
  /** Where it may be: under the bar of iOS, and over the one of the layer, which goes with the keyboard. */
  top: number;
  bottom: SharedValue<number>;
  /** How high its field is at most: a longer text scrolls in it. */
  most: number;
};

/**
 * A passage of a fiche on its own card, over the page (item-title design D6): the same text at the same
 * place, that lifts by its size and by its shadow, then goes back. It leaves its place only if it would be
 * under a bar or the keyboard, and follows them as they move. A shadow is never animated: an empty view under
 * the text has the shadow and the ground, and its opacity alone changes.
 */
export function LiftedPassage({
  ref,
  from,
  home,
  text,
  style,
  arrives,
  field,
  raised,
  shown,
  top,
  bottom,
  most,
}: Props) {
  const { colors } = useTheme();
  const shadow = useShadow('held');
  const reducedMotion = useReducedMotion();
  const height = useSharedValue(from.height + 2 * AROUND.y);
  const width = from.width + 2 * AROUND.x;
  const larger = Math.min(LIFTED.scale - 1, (2 * LIFTED.side) / width);
  const card = useAnimatedStyle(() => {
    const up = raised.get();
    const y = cardTopOf(from.y - AROUND.y, height.get(), top, bottom.get()) + AROUND.y;
    return {
      transform: [
        { translateY: up * (y - from.y) + (1 - up) * (home.y - from.y) },
        { scale: 1 + larger * up },
      ],
    };
  });
  const ground = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Animated.View
      ref={ref}
      testID="lifted-passage"
      // One heading for VoiceOver until it is a field: React Native gives a text inside no focus by hand.
      accessible={field === null}
      accessibilityRole={field === null ? 'header' : undefined}
      accessibilityLabel={field === null ? text : undefined}
      onLayout={({ nativeEvent }) => height.set(nativeEvent.layout.height)}
      style={[
        styles.card,
        {
          left: from.x - AROUND.x,
          top: from.y - AROUND.y,
          width,
        },
        card,
      ]}
    >
      <Animated.View testID="lifted-passage-ground" style={[styles.ground, ground]}>
        <View style={[styles.surface, { backgroundColor: colors.surface }, shadow]} />
      </Animated.View>
      {field === null ? (
        <Animated.View key={text} style={arrives ? entranceOf('content', 0, reducedMotion) : null}>
          <ThemedText style={style}>{text}</ThemedText>
        </Animated.View>
      ) : (
        // It takes the margin of the text: the accents of its first capitals are drawn in it.
        <View testID="passage-field-frame" style={[styles.frame, { marginTop: style.marginTop }]}>
          <TextInput
            accessibilityLabel={field.label}
            value={field.value}
            maxLength={field.max}
            onChangeText={field.onChange}
            onSubmitEditing={({ nativeEvent }) => field.onSubmit(nativeEvent.text)}
            multiline
            autoFocus
            submitBehavior="submit"
            returnKeyType="done"
            enablesReturnKeyAutomatically
            selectionColor={colors.accent}
            textAlignVertical="top"
            style={[styles.field, style, { marginTop: 0, maxHeight: most }]}
          />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: AROUND.x,
    paddingVertical: AROUND.y,
    position: 'absolute',
  },
  ground: {
    ...StyleSheet.absoluteFill,
  },
  surface: {
    borderRadius: 14,
    flex: 1,
  },
  // Scrolled, the field would draw its words over the edge of the card: iOS does not cut it itself.
  frame: {
    overflow: 'hidden',
  },
  // What React Native adds to a field of several lines would move its words.
  field: {
    padding: 0,
  },
});
