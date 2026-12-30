import { useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
} from 'react-native';

import { nextPortions, originalPortions } from '@/features/recipe/servings';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Fold } from '@/ui/motion/Fold';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';

import {
  backToOriginText,
  originText,
  portionsCaption,
  portionsTexts,
  portionsValue,
  type Portions,
} from '../texts';

type Props = {
  portions: Portions;
  onChange: (chosen: number) => void;
};

/**
 * The portions of a recipe with « − » and « + » (RG-108, recipe-portions design D3, D6), and the way
 * back once they are changed. For VoiceOver the value is adjustable; the buttons stay reachable.
 */
export function PortionsControl({ portions, onChange }: Props) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  const [cameBack, setCameBack] = useState(false);
  // « Revenir à 4 » goes away under the finger: the value it brought back is read instead.
  const value = useFocusWhen(cameBack);
  const { servings, chosen } = portions;
  const original = originalPortions(servings);
  const less = nextPortions(servings, chosen, 'less');
  const more = nextPortions(servings, chosen, 'more');
  if (cameBack && chosen !== original) {
    // Changed since, here or in « Pas à pas »: the next way back is a new one.
    setCameBack(false);
  }
  const press = (next: number) => {
    onChange(next);
    // The focus stays on the button, which does not say the value; the adjustable one does.
    AccessibilityInfo.announceForAccessibility(portionsValue({ ...portions, chosen: next }));
  };
  const adjust = ({ nativeEvent: { actionName } }: AccessibilityActionEvent) => {
    onChange(actionName === 'increment' ? more : less);
  };
  const origin = originText(portions);
  const written = portionsValue(portions);
  return (
    <View>
      <View
        testID="portions"
        style={[
          styles.surface,
          stacked ? null : styles.row,
          {
            gap: theme.spacing.sm,
            padding: theme.spacing.sm,
            paddingLeft: theme.spacing.lg,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <View
          ref={value}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={portionsCaption(portions)}
          accessibilityValue={{ text: portionsValue(portions) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={adjust}
          style={stacked ? null : styles.value}
        >
          <ThemedText size="caption" weight="semibold" color="textMuted">
            {portionsCaption(portions)}
          </ThemedText>
          {written.startsWith(String(chosen)) ? (
            <RollingNumber
              weight="semibold"
              value={chosen}
              after={written.slice(String(chosen).length)}
            />
          ) : (
            <Turned face={written}>
              <ThemedText weight="semibold">{written}</ThemedText>
            </Turned>
          )}
        </View>
        <View style={[styles.row, { gap: theme.spacing.sm }]}>
          <StepButton
            icon="minus"
            label={portionsTexts.less}
            disabled={less === chosen}
            onPress={() => press(less)}
          />
          <StepButton
            icon="plus"
            label={portionsTexts.more}
            disabled={more === chosen}
            onPress={() => press(more)}
          />
        </View>
      </View>
      <Fold open={chosen !== original}>
        <View style={[styles.row, styles.back, { columnGap: theme.spacing.sm }]}>
          {origin === null ? null : (
            <ThemedText size="caption" color="textMuted">
              {origin}
            </ThemedText>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setCameBack(true);
              onChange(original);
            }}
            style={({ pressed }) => [
              styles.backButton,
              { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <ThemedText size="caption" weight="semibold" color="accent">
              {backToOriginText(portions)}
            </ThemedText>
          </Pressable>
        </View>
      </Fold>
    </View>
  );
}

type StepButtonProps = {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
};

function StepButton({ icon, label, disabled, onPress }: StepButtonProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minWidth: theme.sizes.target,
          minHeight: theme.sizes.target,
          borderRadius: theme.radius.control,
          backgroundColor: pressed
            ? theme.colors.border
            : tint(theme.colors.textMuted, theme.colors.surface),
        },
      ]}
    >
      <Icon name={icon} size="body" color={disabled ? 'textMuted' : 'accent'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  value: {
    flex: 1,
  },
  back: {
    flexWrap: 'wrap',
  },
  backButton: {
    justifyContent: 'center',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
