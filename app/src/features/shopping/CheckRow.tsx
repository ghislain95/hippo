import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { equivalentLabel } from '@/features/recipe/quantity';
import { CheckCircle } from '@/ui/CheckCircle';
import { ContextMenu, type MenuAction } from '@/ui/ContextMenu';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  checked: boolean;
  name: string;
  /** Under the name, muted. */
  detail?: string;
  /** What VoiceOver reads of it, when it is cut. */
  detailLabel?: string;
  /** At the right; empty without any. */
  amount: string;
  /** A row of the list: its amount stands out, and it is struck through once checked. */
  listed?: boolean;
  /** The first row of its surface, without a line above it. */
  first: boolean;
  onPress: () => void;
  /** Its other gestures: a long press, and VoiceOver's actions. */
  actions?: MenuAction[];
};

/** A row to check by a touch anywhere on it: an ingredient of the sheet, a row of the list. */
export function CheckRow({
  checked,
  name,
  detail = '',
  detailLabel = detail,
  amount,
  listed = false,
  first,
  onPress,
  actions,
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  // Not a style function: the link of the context menu drops it (`ui/ContextMenu`).
  const [pressed, setPressed] = useState(false);
  const struck = listed && checked;
  const amountText =
    amount === '' ? null : (
      <ThemedText
        weight={listed ? 'semibold' : 'regular'}
        color={struck || !listed ? 'textMuted' : 'text'}
        style={[struck ? styles.struck : null, large ? null : styles.amount]}
      >
        {amount}
      </ThemedText>
    );
  return (
    <ContextMenu actions={actions}>
      <Pressable
        testID="check-row"
        // `role`, not `accessibilityRole`: the link of the context menu passes its own `role`.
        role="checkbox"
        accessibilityLabel={[name, equivalentLabel(amount), equivalentLabel(detailLabel)]
          .filter((part) => part !== '')
          .join(', ')}
        accessibilityState={{ checked }}
        {...menuAccessibility(actions)}
        onPress={onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          styles.row,
          {
            gap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingVertical: theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        <CheckCircle checked={checked} />
        <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
          <ThemedText
            color={struck ? 'textMuted' : 'text'}
            style={struck ? styles.struck : undefined}
          >
            {name}
          </ThemedText>
          {large ? amountText : null}
          {detail === '' ? null : (
            <ThemedText size="caption" color="textMuted">
              {detail}
            </ThemedText>
          )}
        </View>
        {large ? null : amountText}
      </Pressable>
    </ContextMenu>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  // A long text kept as the fiche writes it leaves the name its room.
  amount: {
    fontVariant: ['tabular-nums'],
    maxWidth: '45%',
    textAlign: 'right',
  },
  struck: {
    textDecorationLine: 'line-through',
  },
});
