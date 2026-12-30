import { StyleSheet, View } from 'react-native';

import { BarControl } from '@/ui/glass/BarControl';
import { useBarControlSize } from '@/ui/glass/measures';
import { Icon } from '@/ui/Icon';
import { Relay } from '@/ui/motion/Relay';
import { Unrolled } from '@/ui/motion/Unrolled';
import { ProgressRing } from '@/ui/ProgressRing';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { reachedOf, type Contents } from './contents';
import { useLive, type Live } from './live';
import { contentsButtonLabel } from './texts';

type Props = {
  contents: Contents;
  /** The key of the part the reader is at; null before the first. */
  here: Live<string | null>;
  /** How far the fiche is read. */
  percent: Live<number>;
  /** The one of the category. */
  colour: string;
  /** The ring alone, round: beside the buttons of the review, and at the accessibility text sizes. */
  compact: boolean;
  onPress: () => void;
};

/**
 * Where the reader is in the fiche, always at hand at its bottom (RG-149, glass-bars design D4): a ring
 * filled as far as it is read, with a check at the end, the title of the section reached and its place.
 * It opens the « Sommaire » and says the same to VoiceOver in every case, the section reached as its
 * value. Alone in the fiche to follow the scroll, with the title of the native bar: it is drawn again
 * when what it says changes, a few times a screen at most.
 */
export function ReadingBar({ contents, here, percent, colour, compact, onPress }: Props) {
  const theme = useTheme();
  const { spacing } = theme;
  const read = useLive(percent);
  const { rank, title, place, value } = reachedOf(contents, useLive(here));
  const size = useBarControlSize();
  const spoken = {
    accessibilityLabel: contentsButtonLabel(contents.sections.length, read),
    accessibilityValue: { text: value },
  };
  if (compact) {
    return (
      <BarControl
        {...spoken}
        kind="glass"
        onPress={onPress}
        style={[styles.round, { height: size, width: size }]}
      >
        <ProgressRing percent={read} colour={colour} size={size - 2 * spacing.xs}>
          <Icon name="list.bullet" size="callout" color="text" />
        </ProgressRing>
      </BarControl>
    );
  }
  return (
    <BarControl
      {...spoken}
      kind="glass"
      onPress={onPress}
      style={styles.whole}
      contentStyle={{ gap: spacing.md, paddingLeft: spacing.sm, paddingRight: spacing.lg }}
    >
      <ProgressRing percent={read} colour={colour} size={size - 2 * spacing.sm}>
        {/* In a view of its own, as wide as it is: the middle of the ring. */}
        <View>
          <Unrolled there={read === 100}>
            <Icon name="checkmark" size="caption" color="text" weight="semibold" />
          </Unrolled>
        </View>
      </ProgressRing>
      <View style={styles.texts}>
        <Relay rank={rank} text={title}>
          {(text) => (
            // Whole in the « Sommaire », one press away.
            <ThemedText size="callout" weight="semibold" numberOfLines={1}>
              {text}
            </ThemedText>
          )}
        </Relay>
        {/* Told apart by its size and its weight: `textMuted` is under 4.5:1 on dark glass. */}
        <Relay rank={rank} text={place}>
          {(text) => (
            <ThemedText size="caption" numberOfLines={1} style={styles.place}>
              {text}
            </ThemedText>
          )}
        </Relay>
      </View>
    </BarControl>
  );
}

const styles = StyleSheet.create({
  round: {
    alignSelf: 'center',
  },
  whole: {
    flex: 1,
  },
  texts: {
    flex: 1,
  },
  place: {
    fontVariant: ['tabular-nums'],
  },
});
