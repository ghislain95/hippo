import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

export type SegmentOption<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: readonly SegmentOption<T>[];
  selected: T;
  onChange: (value: T) => void;
};

/**
 * A segmented choice drawn by the app (settings design D7): one button per option, the chosen one
 * selected; side by side, one under the other at the accessibility text sizes.
 */
export function ChoiceSegment<T extends string>({ options, selected, onChange }: Props<T>) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  return (
    <View
      style={[
        styles.track,
        {
          flexDirection: stacked ? 'column' : 'row',
          gap: theme.spacing.xxs,
          padding: theme.spacing.xxs,
          borderRadius: theme.radius.control,
          backgroundColor: theme.colors.background,
        },
      ]}
    >
      {options.map(({ value, label }) => {
        const chosen = value === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            onPress={() => {
              if (!chosen) {
                onChange(value);
              }
            }}
            style={({ pressed }) => [
              styles.segment,
              {
                flexBasis: stacked ? undefined : 0,
                minHeight: theme.sizes.target,
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radius.control - theme.spacing.xxs,
                opacity: pressed && !chosen ? 0.6 : 1,
              },
              chosen && {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            <ThemedText
              size="callout"
              weight={chosen ? 'semibold' : 'regular'}
              style={styles.label}
            >
              {label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    alignItems: 'stretch',
  },
  segment: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
});
