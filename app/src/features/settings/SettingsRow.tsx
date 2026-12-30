import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { RollingNumber } from '@/ui/motion/RollingNumber';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { PENDING_LABEL, PENDING_VALUE } from './texts';

/** How every row of Réglages is laid out: its icon, its words, then what ends it. */
export function useRowStyle(): ViewStyle {
  const { sizes, spacing } = useTheme();
  return {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: sizes.target,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  };
}

/** The name of a row, and its value at the other end, or under it when there is no room. */
export function RowWords({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.words, { columnGap: theme.spacing.md }]}>{children}</View>;
}

type Props = {
  /** `SettingsIcon`, or `UnfoldedIcon` in what a row unfolds. */
  icon?: ReactNode;
  label: string;
  value: string;
  /** The number `value` starts with, when it is one: it rolls to the next. */
  count?: number;
};

/** One line of a section of Réglages, read as a whole; a value not known yet is read « en attente ». */
export function SettingsRow({ icon, label, value, count }: Props) {
  const row = useRowStyle();
  return (
    <View
      accessible
      accessibilityLabel={`${label} : ${value === PENDING_VALUE ? PENDING_LABEL : value}`}
      style={row}
    >
      {icon}
      <RowWords>
        <ThemedText>{label}</ThemedText>
        {count === undefined ? (
          <ThemedText color="textMuted">{value}</ThemedText>
        ) : (
          <RollingNumber
            color="textMuted"
            value={count}
            after={value.slice(String(count).length)}
          />
        )}
      </RowWords>
    </View>
  );
}

const styles = StyleSheet.create({
  words: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});
