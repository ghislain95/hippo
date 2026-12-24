import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSeen } from '@/features/navigation/useSeen';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';

import type { Walk } from './navigation';
import type { EditionStory } from './stories';
import { controlLabel, placeText, storyTexts } from './texts';

type Props = {
  walk: Walk;
  onGo: (story: EditionStory) => void;
  /** Its height: the screen leaves as much free under its content. */
  onLayout: (event: LayoutChangeEvent) => void;
};

/**
 * The bar at the bottom of the screen of an event (RG-122, RG-133, edition-redesign design D11):
 * « Précédente », its place among the events not dismissed, « Suivante ». Above the tab bar, over
 * what scrolls; the first has no « Précédente », the last no « Suivante ».
 */
export function StoryPager({ walk, onGo, onLayout }: Props) {
  const theme = useTheme();
  // In a tab, the inset counts the tab bar (conventions-app, « Routes et navigation »).
  const { bottom } = useSafeAreaInsets();
  const { previous, next, place, count } = walk;
  const [height, setHeight] = useState(0);
  useToastRoom(useSeen() ? height : 0);
  return (
    <View
      testID="story-pager"
      onLayout={(event) => {
        setHeight(event.nativeEvent.layout.height);
        onLayout(event);
      }}
      style={[
        styles.bar,
        {
          bottom,
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.sm,
          paddingVertical: theme.spacing.xs,
          borderTopColor: theme.colors.border,
          backgroundColor: theme.colors.background,
        },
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
        <ThemedText size="caption" color="textMuted" style={styles.place}>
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
    </View>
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

function PagerButton({ label, target, icon, after = false, onPress }: ButtonProps) {
  const theme = useTheme();
  const chevron = <Icon name={icon} size="callout" color="accent" />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={controlLabel(label, target)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          gap: theme.spacing.xs,
          minHeight: theme.sizes.target,
          minWidth: theme.sizes.target,
          paddingHorizontal: theme.spacing.sm,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      {after ? null : chevron}
      <ThemedText size="callout" color="accent" style={styles.label}>
        {label}
      </ThemedText>
      {after ? chevron : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    left: 0,
    position: 'absolute',
    right: 0,
  },
  side: {
    alignItems: 'flex-start',
    flex: 1,
  },
  end: {
    alignItems: 'flex-end',
  },
  place: {
    textAlign: 'center',
  },
  button: {
    alignItems: 'center',
    flexDirection: 'row',
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
});
