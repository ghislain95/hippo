import { StyleSheet, View } from 'react-native';

import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { BUDGET_ALERT_TITLE, budgetAlertText } from './statsText';

type Props = {
  /** Aujourd'hui opens Réglages with it; Réglages draws it without. */
  onPress?: () => void;
};

/**
 * « Budget du mois atteint » (RG-81, settings design D4; mockups S2, S4): no analysis until the
 * 1st of the next month in Paris time. On a danger tint of the surface.
 */
export function BudgetAlert({ onPress }: Props) {
  const theme = useTheme();
  const now = useNow();
  const message = budgetAlertText(now);
  const box = {
    gap: theme.spacing.md,
    padding: theme.spacing.lg,
    minHeight: theme.sizes.target,
    borderRadius: theme.radius.card,
    borderColor: theme.colors.border,
  };
  const background = tint(theme.colors.danger, theme.colors.surface);
  const content = (
    <>
      <Icon name="exclamationmark.triangle.fill" size="subheading" color="danger" />
      <View style={[styles.text, { gap: theme.spacing.xxs }]}>
        <ThemedText weight="semibold">{BUDGET_ALERT_TITLE}</ThemedText>
        <ThemedText size="callout">{message}</ThemedText>
      </View>
      {onPress === undefined ? null : <Icon name="chevron.right" />}
    </>
  );
  const label = `${BUDGET_ALERT_TITLE}. ${message}`;
  if (onPress === undefined) {
    return (
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLabel={label}
        style={[styles.alert, box, { backgroundColor: background }]}
      >
        {content}
      </View>
    );
  }
  // A button for VoiceOver: on iOS the alert role carries no trait (RCTViewManager), so it
  // would not say it can be pressed; the hint says where it goes.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Ouvre Réglages"
      onPress={onPress}
      raised="row"
      style={({ pressed }) => [
        styles.alert,
        box,
        { backgroundColor: pressed ? theme.colors.border : background },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  alert: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  text: {
    flexShrink: 1,
    flexGrow: 1,
  },
});
