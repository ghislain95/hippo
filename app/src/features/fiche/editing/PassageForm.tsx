import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type TextInputInstance,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

export type PassageField = {
  /** What VoiceOver calls it: read over it too, when the card has several or `named` it. */
  label: string;
  value: string;
  /** As many characters at most. */
  max: number;
  /** How the fiche draws its words. */
  style: TextStyle;
  /** The return key: these words are kept; another line of them; or the next field. */
  returns: 'keeps' | 'breaks' | 'next';
  /** Its label is read over it even when it is alone. */
  named?: boolean;
  /** What it asks for while it is empty. */
  asks?: string;
  onChange: (words: string) => void;
  /** The return key of a field that `keeps`. */
  onSubmit: (words: string) => void;
};

/**
 * A line read over the fields: what an annotation is about, what an addition comes after, for how many a
 * quantity is written.
 */
export type FormNote = {
  text: string;
  /** Cut after as many lines. */
  lines?: number;
};

/** What is read over the fields takes room that the passage does not have in the fiche. */
export const isTaller = (
  fields: readonly Pick<PassageField, 'named'>[],
  notes: readonly FormNote[],
): boolean => notes.length > 0 || fields.length > 1 || fields.some(({ named }) => named === true);

type InPlaceOfProps = {
  /** Null without any: a passage that is not written yet. */
  words: ReactNode;
  /** From 0, the words, to 1, the form (`useOpening`). */
  turned: SharedValue<number>;
  /** It is there: the words leave. */
  opened: boolean;
  children: ReactNode;
};

/** What takes the place of words, by its opacity alone, on the UI thread: a card is never empty meanwhile. */
export function InPlaceOf({ words, turned, opened, children }: InPlaceOfProps) {
  const comes = useAnimatedStyle(() => ({ opacity: turned.get() }));
  const leaves = useAnimatedStyle(() => ({ opacity: 1 - turned.get() }));
  return (
    <>
      <Animated.View testID="passage-form" style={[comes, opened ? styles.there : null]}>
        {children}
      </Animated.View>
      {words === null || opened ? null : (
        <Animated.View {...DECORATION} testID="passage-form-words" style={[styles.words, leaves]}>
          {words}
        </Animated.View>
      )}
    </>
  );
}

/** The height of a line, in sizes of its text, as iOS draws it. */
const LINE = 1.3;

type Props = {
  fields: readonly PassageField[];
  notes: readonly FormNote[];
  /** The first field: the layer gives it the keyboard (`useOpening`). */
  first: RefObject<TextInputInstance | null>;
  /** How high it is at most: beyond, it scrolls, and the field that is written in is brought into view. */
  most: number;
};

/** The fields of a passage with what they are, side by side, or one under the other with large texts. */
export function PassageForm({ fields, notes, first, most }: Props) {
  const { colors, radius, sizes, spacing, textSizes } = useTheme();
  const { fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  const inputs = useRef<(TextInputInstance | null)[]>([]);
  const several = fields.length > 1;
  const inColumn = several && large;

  // Known once they are laid out; a line each until then.
  const caption = LINE * textSizes.caption * fontScale;
  const [noteHeight, setNoteHeight] = useState(notes.length * caption);
  const [labelHeight, setLabelHeight] = useState(caption);
  const isNamed = several || fields.some(({ named }) => named === true);
  const overField = isNamed ? labelHeight + spacing.xs : 0;
  // One under the other, each is whole with its label, and the note goes out of sight.
  const overAll = notes.length === 0 || inColumn ? 0 : noteHeight + spacing.sm;
  const fieldMost = Math.max(most - overField - overAll, sizes.target);

  const scroll = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(0);
  const focused = useRef(0);
  const column = useRef(0);
  const places = useRef(new Map<number, { y: number; height: number }>());
  const reveal = useCallback(() => {
    const place = places.current.get(focused.current);
    if (place === undefined) {
      return;
    }
    const top = column.current + place.y;
    const last = top + place.height - most;
    const y = Math.min(Math.max(scrolled.current, last), top);
    if (Math.abs(y - scrolled.current) >= 1) {
      scrolled.current = y;
      scroll.current?.scrollTo({ y, animated: !reducedMotion });
    }
  }, [most, reducedMotion]);
  // The keyboard leaves less room.
  useEffect(reveal, [reveal]);

  return (
    <ScrollView
      ref={scroll}
      testID="passage-form-scroll"
      alwaysBounceVertical={false}
      keyboardShouldPersistTaps="handled"
      scrollsToTop={false}
      scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => {
        scrolled.current = nativeEvent.contentOffset.y;
      }}
      style={{ maxHeight: most }}
      contentContainerStyle={{ gap: spacing.sm }}
    >
      {notes.length === 0 ? null : (
        <View onLayout={heightTo(setNoteHeight)}>
          {notes.map(({ text, lines }) => (
            <ThemedText key={text} size="caption" color="textMuted" numberOfLines={lines}>
              {text}
            </ThemedText>
          ))}
        </View>
      )}
      <View
        testID="passage-fields"
        onLayout={({ nativeEvent }) => {
          column.current = nativeEvent.layout.y;
          reveal();
        }}
        style={{ flexDirection: large ? 'column' : 'row', gap: spacing.sm }}
      >
        {fields.map((field, index) => (
          <View
            key={field.label}
            testID="passage-field"
            onLayout={({ nativeEvent: { layout } }) => {
              places.current.set(index, { y: layout.y, height: layout.height });
              reveal();
            }}
            style={[
              { gap: spacing.xs },
              // The first one, a quantity, is short.
              large ? null : index === 0 && several ? styles.short : styles.long,
            ]}
          >
            {several || field.named === true ? (
              // The field says it itself.
              <ThemedText
                accessible={false}
                size="caption"
                weight="semibold"
                color="textMuted"
                onLayout={heightTo(setLabelHeight)}
              >
                {field.label}
              </ThemedText>
            ) : null}
            <Field
              {...field}
              ref={(input) => {
                inputs.current[index] = input;
                if (index === 0) {
                  first.current = input;
                }
              }}
              onFocus={() => {
                focused.current = index;
                reveal();
              }}
              onNext={() => inputs.current[index + 1]?.focus()}
              most={fieldMost}
              box={
                several
                  ? {
                      backgroundColor: colors.soft,
                      borderRadius: radius.control,
                      minHeight: sizes.target,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: spacing.md,
                    }
                  : null
              }
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const heightTo =
  (set: (height: number) => void) =>
  ({ nativeEvent }: LayoutChangeEvent) =>
    set(nativeEvent.layout.height);

type FieldProps = PassageField & {
  ref?: Ref<TextInputInstance>;
  onFocus?: () => void;
  onNext?: () => void;
  most: number;
  /** What it is written in; null where it takes the very place of the text. */
  box?: ViewStyle | null;
};

export function Field({
  ref,
  label,
  value,
  max,
  style,
  returns,
  asks,
  onFocus,
  onChange,
  onSubmit,
  onNext,
  most,
  box = null,
}: FieldProps) {
  const { colors } = useTheme();
  // Its room is the field's own: all of it takes the touch.
  const { backgroundColor, borderRadius, ...room } = box ?? {};
  return (
    // It takes the margin of the text: the accents of its first capitals are drawn in it.
    <View
      testID="passage-field-frame"
      style={[styles.frame, { marginTop: style.marginTop, backgroundColor, borderRadius }]}
    >
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        value={value}
        maxLength={max}
        placeholder={asks}
        placeholderTextColor={colors.textMuted}
        onFocus={onFocus}
        onChangeText={onChange}
        onSubmitEditing={({ nativeEvent }) =>
          returns === 'next' ? onNext?.() : returns === 'keeps' ? onSubmit(nativeEvent.text) : null
        }
        multiline
        submitBehavior={returns === 'breaks' ? 'newline' : 'submit'}
        returnKeyType={returns === 'keeps' ? 'done' : returns === 'next' ? 'next' : 'default'}
        enablesReturnKeyAutomatically={returns === 'keeps'}
        selectionColor={colors.accent}
        textAlignVertical="top"
        style={[styles.field, style, { marginTop: 0, maxHeight: most }, room]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  there: {
    opacity: 1,
  },
  words: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  short: {
    flex: 2,
  },
  long: {
    flex: 3,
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
