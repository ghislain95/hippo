import { StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { readingTexts, resumeLabel, resumeText } from './texts';

type Props = {
  percent: number;
  onResume: () => void;
  onDismiss: () => void;
};

/** What answers the finger alone when iOS reduces motion. */
const PRESSED = 0.6;

/** « Reprendre à N % » with its ✕, over the bottom of a fiche reopened in progress (E3). */
export function ResumeOffer({ percent, onResume, onDismiss }: Props) {
  const theme = useTheme();
  return (
    <View
      testID="fiche-resume"
      style={[
        styles.pill,
        {
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.accent,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resumeLabel(percent)}
        onPress={onResume}
        drop={null}
        style={({ pressed }) => [
          styles.resume,
          {
            opacity: pressed ? PRESSED : 1,
            minHeight: theme.sizes.target,
            paddingLeft: theme.spacing.lg,
            paddingRight: theme.spacing.sm,
            paddingVertical: theme.spacing.sm,
          },
        ]}
      >
        <ThemedText size="callout" weight="semibold" style={{ color: theme.onAccent }}>
          {resumeText(percent)}
        </ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={readingTexts.dismissResume}
        onPress={onDismiss}
        drop={null}
        style={({ pressed }) => ({
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          opacity: pressed ? PRESSED : 1,
        })}
      >
        <Icon name="xmark" size="callout" tintColor={theme.onAccent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  resume: {
    flexShrink: 1,
    justifyContent: 'center',
  },
});
