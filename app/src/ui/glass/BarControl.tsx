import type { ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityValue,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Pressable } from '@/ui/motion/Pressable';
import { TurnedGround } from '@/ui/motion/Turned';
import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { Glass } from './Glass';
import { useBarControlSize } from './measures';

type Props = {
  children: ReactNode;
  /** In glass; or filled with ink, ivory in the dark theme, for the main action of a bar. */
  kind: 'glass' | 'ink';
  onPress: () => void;
  /** Where it is in its bar. */
  onLayout?: (event: LayoutChangeEvent) => void;
  /** What VoiceOver says when what is written is not enough. */
  accessibilityLabel?: string;
  /** What it says after its name, when that changes. */
  accessibilityValue?: AccessibilityValue;
  /** It does nothing, and the ink leaves it: as a `Button` of a page. */
  disabled?: boolean;
  /** Its place in the bar. */
  style?: StyleProp<ViewStyle>;
  /** How what is in it is laid out, from its middle. */
  contentStyle?: StyleProp<ViewStyle>;
  /** What it is on, when that is not the page: deep water is dark in the light theme too. */
  ground?: 'light' | 'dark';
};

/**
 * What is pressed in a `FloatingBar`: a pill, higher than a target. It gives way under the finger; with
 * reduced motion what is drawn on it is paler, never the glass itself (`Glass`, glass-bars design D2).
 */
export function BarControl({
  children,
  kind,
  onPress,
  onLayout,
  accessibilityLabel,
  accessibilityValue,
  disabled = false,
  style,
  contentStyle,
  ground,
}: Props) {
  const theme = useTheme();
  const { colors } = ground === undefined ? theme : themeFor(ground);
  const reducedMotion = useReducedMotion();
  const minHeight = useBarControlSize();
  const radius = minHeight / 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
      disabled={disabled}
      onPress={onPress}
      onLayout={onLayout}
      drop={null}
      style={[{ minHeight }, style]}
    >
      {({ pressed }) => {
        const content = (
          <View
            testID="bar-control-content"
            style={[styles.content, contentStyle, { opacity: pressed && reducedMotion ? 0.6 : 1 }]}
          >
            {children}
          </View>
        );
        return kind === 'glass' ? (
          <Glass radius={radius} ground={ground} style={styles.ground}>
            {content}
          </Glass>
        ) : (
          <View
            testID="bar-control-ink"
            style={[
              styles.ground,
              {
                borderRadius: radius,
                borderWidth: disabled ? StyleSheet.hairlineWidth : 0,
                borderColor: colors.border,
                backgroundColor: disabled ? colors.surface : colors.action,
              },
            ]}
          >
            <TurnedGround
              face={disabled}
              colour={disabled ? colors.surface : colors.action}
              radius={radius}
            />
            {content}
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ground: {
    flexGrow: 1,
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    flexGrow: 1,
    justifyContent: 'center',
  },
});
