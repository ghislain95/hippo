import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { readingTexts, resumeLabel, resumeText } from './texts';

type Props = {
  percent: number;
  onResume: () => void;
  onDismiss: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

/** « Reprendre à N % » with its ✕, under the progress bar of a fiche reopened in progress (E3). */
export function ResumeOffer({ percent, onResume, onDismiss, onLayout }: Props) {
  const theme = useTheme();
  return (
    <View
      testID="fiche-resume"
      style={[styles.row, { paddingVertical: theme.spacing.sm }]}
      onLayout={onLayout}
    >
      <View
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
          style={{
            justifyContent: 'center',
            minHeight: theme.sizes.target,
            paddingLeft: theme.spacing.lg,
            paddingRight: theme.spacing.sm,
          }}
        >
          <ThemedText size="callout" weight="semibold" style={{ color: theme.onAccent }}>
            {resumeText(percent)}
          </ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={readingTexts.dismissResume}
          onPress={onDismiss}
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: theme.sizes.target,
            minHeight: theme.sizes.target,
          }}
        >
          <Icon name="xmark" size="callout" tintColor={theme.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
  },
  pill: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
