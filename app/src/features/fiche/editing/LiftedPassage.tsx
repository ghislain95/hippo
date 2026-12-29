import { useState, type ReactNode, type Ref } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { entranceOf, timingOf, transitionOf } from '@/ui/motion/movements';
import { useShadow } from '@/ui/relief';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import {
  Field,
  InPlaceOf,
  isTaller,
  PassageForm,
  type FormNote,
  type PassageField,
} from './PassageForm';
import { cardTopOf, type Frame } from './place';
import type { Opening } from './useOpening';

/** What the card is around its text, in points: as wide as the page, it stays off the edges of the screen. */
export const AROUND = { x: 8, y: 7 };

/** How much larger it is once lifted, and by how many points at most on each side. */
const LIFTED = { scale: 1.02, side: 2 };

type Props = {
  ref: Ref<ViewInstance>;
  from: Frame;
  home: Frame;
  /** What VoiceOver reads of it until it is a field. */
  read: string;
  /** A title is a heading. */
  heading: boolean;
  /** Its words, as the fiche draws them. */
  children: ReactNode;
  /** Its words have just taken the place of others: they come in. */
  arrives: boolean;
  /** Null while it is only lifted. */
  fields: readonly PassageField[] | null;
  /** Read over the fields. */
  notes: readonly FormNote[];
  opening: Opening;
  /** It fades where it is: there is no place in the fiche for it. */
  fades: boolean;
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
 * the text has the shadow and the ground, and its opacity alone changes. Taller once it is written, its
 * ground there fades in and out over the one of the text (fiche-passages design D10).
 */
export function LiftedPassage({
  ref,
  from,
  home,
  read,
  heading,
  children,
  arrives,
  fields,
  notes,
  opening,
  fades,
  raised,
  shown,
  top,
  bottom,
  most,
}: Props) {
  const reducedMotion = useReducedMotion();
  const height = useSharedValue(from.height + 2 * AROUND.y);
  const width = from.width + 2 * AROUND.x;
  const larger = Math.min(LIFTED.scale - 1, (2 * LIFTED.side) / width);
  /** How high it is as a form, once it was one: what is left of it fades at that height. */
  const [tall, setTall] = useState<number | null>(null);
  const isForm = fields !== null && isTaller(fields, notes);
  const card = useAnimatedStyle(() => {
    const up = raised.get();
    const y = cardTopOf(from.y - AROUND.y, height.get(), top, bottom.get()) + AROUND.y;
    return {
      opacity: fades ? shown.get() : 1,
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
      accessible={fields === null}
      accessibilityRole={fields === null && heading ? 'header' : undefined}
      accessibilityLabel={fields === null ? read : undefined}
      onLayout={({ nativeEvent }) => {
        const next = nativeEvent.layout.height;
        if (isForm) {
          setTall(next);
        }
        // Another height at once would move the card at once too, where it has no room.
        height.set(
          (isForm || tall !== null) && !reducedMotion ? withTiming(next, timingOf('enter')) : next,
        );
      }}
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
        <Ground height={isForm ? from.height + 2 * AROUND.y : null} />
        {isForm || tall !== null ? <TallGround height={tall} gone={!isForm} /> : null}
      </Animated.View>
      {fields === null ? (
        <Animated.View
          key={read}
          style={arrives ? entranceOf('content', 0, reducedMotion || tall !== null) : null}
        >
          {children}
        </Animated.View>
      ) : isForm ? (
        // Around both: the words that leave are where the card had them.
        <View>
          <InPlaceOf
            words={read === '' ? null : children}
            turned={opening.turned}
            opened={opening.opened}
          >
            <PassageForm fields={fields} notes={notes} first={opening.first} most={most} />
          </InPlaceOf>
        </View>
      ) : (
        fields.map((field) => (
          <Field key={field.label} {...field} ref={opening.first} most={most} />
        ))
      )}
    </Animated.View>
  );
}

/** The surface of the card and its shadow, as high as the card without a height of its own. */
function Ground({ height }: { height: number | null }) {
  const { colors } = useTheme();
  const shadow = useShadow('held');
  return (
    <View
      style={[
        height === null ? styles.surface : { height },
        styles.corners,
        { backgroundColor: colors.surface },
        shadow,
      ]}
    />
  );
}

/** The ground of the form, over the one of the text: it comes and goes by its opacity alone. */
function TallGround({ height, gone }: { height: number | null; gone: boolean }) {
  const reducedMotion = useReducedMotion();
  const [coming] = useState(() => entranceOf('content', 0, true));
  return (
    <Animated.View
      testID="lifted-passage-form-ground"
      style={[
        gone && height !== null ? [styles.top, { height }] : styles.ground,
        { opacity: gone ? 0 : 1 },
        reducedMotion ? null : fading,
      ]}
    >
      <Animated.View style={[styles.surface, coming]}>
        <Ground height={null} />
      </Animated.View>
    </Animated.View>
  );
}

const fading = transitionOf('enter', 'opacity');

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: AROUND.x,
    paddingVertical: AROUND.y,
    position: 'absolute',
  },
  ground: {
    ...StyleSheet.absoluteFill,
  },
  top: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  surface: {
    flex: 1,
  },
  corners: {
    borderRadius: 14,
  },
});
