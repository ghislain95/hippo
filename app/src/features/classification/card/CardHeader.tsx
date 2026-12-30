import { useHeaderHeight } from 'expo-router/react-navigation';
import type { Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type TextInputInstance,
  type ViewInstance,
} from 'react-native';

import { DECORATION } from '@/ui/art/decoration';
import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { InkPattern } from '@/ui/art/InkPattern';
import { categoryPattern } from '@/ui/art/patternOf';
import { symbolOf } from '@/ui/categoryIcons';
import { categoryFill, seeThrough } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Turned } from '@/ui/motion/Turned';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { oneLine } from '../names';
import type { CardView } from './cardState';
import { cardTexts } from './cardTexts';

type Props = Pick<CardView, 'path' | 'colour' | 'icon'> & {
  ref?: Ref<ViewInstance>;
  /** It is on its way to the category just created (design D11): one sees it there, and no longer here. */
  hasLeft?: boolean;
  /** The category, whose curves it has; null for a new one, which has none yet. */
  id: number | null;
  name: string;
  description: string;
  onName: (name: string) => void;
  onDescription: (description: string) => void;
  /** The icon, pressed: the colours and the icons. */
  onIcon: () => void;
  /** Why the name, or the description, cannot be sent: said under it. */
  nameSaid: string | null;
  descriptionSaid: string | null;
  /** False while the card is being sent. */
  editable: boolean;
  nameField: Ref<TextInputInstance>;
};

/** Larger than on a tile, as on the page of a category. */
const CURVES_SCALE = 1.35;
/** A line drawn on the fill, and the ground of the icon, in the colour written there. */
const LINE_OPACITY = 0.45;
const ICON_GROUND_OPACITY = 0.18;

/**
 * What a category will be (category-card design D4): a surface in its colour with its curves, which goes
 * under the native bar, with where it goes, its name, its icon and its description. Everything written
 * on it is in the one colour readable there, a refusal too, that its icon tells.
 */
export function CardHeader({
  ref,
  hasLeft = false,
  id,
  path,
  colour,
  icon,
  name,
  description,
  onName,
  onDescription,
  onIcon,
  nameSaid,
  descriptionSaid,
  editable,
  nameField,
}: Props) {
  const { fonts, radius, sizes, spacing, textSizes, titleSizes } = useTheme();
  const { width, height } = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const barHeight = useHeaderHeight();
  const { fill, on, curves } = categoryFill(colour);
  const field = { color: on, minHeight: sizes.target, paddingVertical: spacing.xs } as const;

  return (
    <View
      ref={ref}
      testID="card-header"
      style={{
        opacity: hasLeft ? 0 : 1,
        gap: spacing.sm,
        paddingTop: barHeight + spacing.xs,
        paddingHorizontal: spacing.lg,
        // What it says ends where the ink line begins.
        paddingBottom: (INK_LINE.height * width) / INK_LINE.width,
      }}
    >
      {/* Above it too: a pull uncovers it where it scrolls with the list. */}
      <View {...DECORATION} style={[styles.behind, { top: -height }]}>
        <Turned face={fill} solid fills style={StyleSheet.absoluteFill}>
          <View testID="card-fill" style={[styles.fill, { backgroundColor: fill }]} />
        </Turned>
      </View>
      {/* As on the page of a category: at these sizes the texts have no limit of height. */}
      {large ? null : (
        <View {...DECORATION} style={[styles.behind, styles.curves]}>
          <InkPattern {...categoryPattern(id ?? 0)} on={curves} scale={CURVES_SCALE} />
        </View>
      )}
      <View style={[styles.head, { gap: spacing.md }]}>
        <View style={styles.texts}>
          <ThemedText testID="card-path" size="callout" weight="semibold" style={{ color: on }}>
            {path}
          </ThemedText>
          <TextInput
            ref={nameField}
            accessibilityLabel={cardTexts.name}
            accessibilityHint={nameSaid ?? undefined}
            placeholder={cardTexts.namePlaceholder}
            placeholderTextColor={on}
            value={name}
            onChangeText={(text) => onName(oneLine(text))}
            editable={editable}
            autoCapitalize="sentences"
            // A long name goes on another line, and the return key closes the keyboard: it never writes.
            multiline
            scrollEnabled={false}
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            selectionColor={on}
            style={[
              field,
              {
                fontFamily: fonts.title,
                fontSize: titleSizes.heading,
                fontWeight: '700',
              },
            ]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cardTexts.icon}
          onPress={onIcon}
          style={({ pressed }) => [
            styles.icon,
            {
              width: sizes.row,
              height: sizes.row,
              borderRadius: radius.card,
              backgroundColor: seeThrough(on, ICON_GROUND_OPACITY),
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Turned face={symbolOf(icon)} style={styles.icon}>
            <Icon name={symbolOf(icon)} size="heading" tintColor={on} fixed />
          </Turned>
          <View
            style={[
              styles.icon,
              styles.pencil,
              {
                bottom: -spacing.xs,
                right: -spacing.xs,
                width: sizes.swatchCheck,
                height: sizes.swatchCheck,
                borderRadius: radius.pill,
                backgroundColor: on,
              },
            ]}
          >
            <Icon name="pencil" size="caption" tintColor={fill} fixed />
          </View>
        </Pressable>
      </View>
      <Refusal text={nameSaid} colour={on} />
      <View
        style={{
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: seeThrough(on, LINE_OPACITY),
        }}
      >
        <TextInput
          accessibilityLabel={cardTexts.description}
          accessibilityHint={descriptionSaid ?? undefined}
          placeholder={cardTexts.descriptionPlaceholder}
          placeholderTextColor={on}
          value={description}
          onChangeText={onDescription}
          editable={editable}
          multiline
          scrollEnabled={false}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          selectionColor={on}
          style={[field, { fontSize: textSizes.callout }]}
        />
      </View>
      <Refusal text={descriptionSaid} colour={on} />
      <ThemedText size="caption" style={{ color: on }}>
        {cardTexts.aiReads}
      </ThemedText>
      <InkLine />
    </View>
  );
}

/**
 * Why a field cannot be sent, under it: by its icon and its words, not by the red of errors. At once: the
 * tabs and the list are where the header ends, which is measured (`StillHeader`).
 */
function Refusal({ text, colour }: { text: string | null; colour: string }) {
  const { spacing } = useTheme();
  return text === null ? null : (
    <View accessible style={[styles.refusal, { gap: spacing.xs }]}>
      <Icon name="exclamationmark.triangle" size="callout" tintColor={colour} />
      <ThemedText size="callout" weight="semibold" style={[styles.said, { color: colour }]}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  behind: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  fill: {
    flex: 1,
  },
  curves: {
    top: 0,
    overflow: 'hidden',
  },
  head: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencil: {
    position: 'absolute',
  },
  refusal: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  said: {
    flexShrink: 1,
  },
});
