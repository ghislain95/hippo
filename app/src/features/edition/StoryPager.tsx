import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSeen } from '@/features/navigation/useSeen';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { Glass } from '@/ui/glass/Glass';
import { useBarControlSize } from '@/ui/glass/measures';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { hasPager, type Walk } from './navigation';
import type { EditionStory } from './stories';
import { controlLabel, placeText, storyTexts } from './texts';

type Props = {
  /** With nothing to say (`hasPager`), the bar goes down as it was. */
  walk: Walk;
  onGo: (story: EditionStory) => void;
  /** Its height (`useBarHeight`): the screen leaves as much free under its content. */
  height: number;
  onHeight: (height: number) => void;
};

/**
 * The bar at the bottom of the screen of an event (RG-122, RG-133, edition-redesign design D11):
 * « Précédente », its place among the events not dismissed, « Suivante », in one pill of glass over
 * what scrolls; the first has no « Précédente », the last no « Suivante ». At the accessibility text
 * sizes the arrows are alone, where their names would go to many lines (glass-bars design D5).
 */
export function StoryPager({ walk, onGo, height, onHeight }: Props) {
  const theme = useTheme();
  const control = useBarControlSize();
  const says = hasPager(walk);
  const [said, setSaid] = useState(walk);
  if (says && said !== walk) {
    setSaid(walk);
  }
  const { previous, next, place, count } = says ? walk : said;
  useToastRoom(useSeen() && says ? height : 0);
  return (
    <FloatingBar testID="story-pager" onHeight={onHeight} gone={!says}>
      <Glass
        radius={control / 2}
        // As close as it takes for the names to hold on one line at the largest standard text size.
        style={[
          styles.bar,
          { gap: theme.spacing.xs, minHeight: control, paddingHorizontal: theme.spacing.xs },
        ]}
      >
        <View style={styles.side}>
          {previous === null ? null : (
            <PagerButton
              label={storyTexts.previous}
              target={previous}
              icon="chevron.left"
              onPress={() => onGo(previous)}
            />
          )}
        </View>
        {place === null ? null : (
          // Not `textMuted`: it is under 4.5:1 on dark glass.
          <ThemedText size="caption" style={styles.place}>
            {placeText(place, count)}
          </ThemedText>
        )}
        <View style={[styles.side, styles.end]}>
          {next === null ? null : (
            <PagerButton
              label={storyTexts.next}
              target={next}
              icon="chevron.right"
              after
              onPress={() => onGo(next)}
            />
          )}
        </View>
      </Glass>
    </FloatingBar>
  );
}

type ButtonProps = {
  label: string;
  /** The event it shows, which VoiceOver names. */
  target: EditionStory;
  icon: 'chevron.left' | 'chevron.right';
  /** The chevron after the label. */
  after?: boolean;
  onPress: () => void;
};

/** It alone answers the finger, not the pill: it shrinks, and is paler with reduced motion. */
function PagerButton({ label, target, icon, after = false, onPress }: ButtonProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const alone = useAccessibilityTextSize();
  const chevron = <Icon name={icon} size="callout" color="accent" />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={controlLabel(label, target)}
      onPress={onPress}
      drop={null}
      style={({ pressed }) => [
        styles.button,
        {
          gap: theme.spacing.xs,
          minHeight: theme.sizes.target,
          minWidth: theme.sizes.target,
          paddingHorizontal: theme.spacing.xs,
          opacity: pressed && reducedMotion ? 0.6 : 1,
        },
      ]}
    >
      {after ? null : chevron}
      {alone ? null : (
        <ThemedText size="callout" color="accent" style={styles.label}>
          {label}
        </ThemedText>
      )}
      {after ? chevron : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
  },
  side: {
    alignItems: 'flex-start',
    flex: 1,
  },
  end: {
    alignItems: 'flex-end',
  },
  place: {
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  button: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
});
