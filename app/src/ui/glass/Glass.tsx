import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { themeFor } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedTransparency } from '@/ui/useReducedTransparency';

type Props = {
  children: ReactNode;
  radius: number;
  /** Where its children are, never a colour nor an opacity: iOS draws no glass under an opacity of 0. */
  style?: StyleProp<ViewStyle>;
  /** What it is on, when that is not the page: deep water is dark in the light theme too. */
  ground?: 'light' | 'dark';
};

/** Whether iOS has glass (26): the native bars then let what is under them through. */
export const hasGlass = isGlassEffectAPIAvailable;

/**
 * What a control that floats over the page is made of: the glass of iOS, in the theme of the app, which
 * may not be that of the iPhone; without it, or with iOS set to reduce transparency, a plain surface
 * with an edge. It never answers the finger itself, as that of iOS can: the control on it does, and it
 * may hold two. The only importer of expo-glass-effect (glass-bars design D2).
 */
export function Glass({ children, radius, style, ground }: Props) {
  const own = useTheme();
  const { scheme, colors } = ground === undefined ? own : themeFor(ground);
  const reducedTransparency = useReducedTransparency();
  if (hasGlass() && !reducedTransparency) {
    return (
      <GlassView
        testID="glass"
        glassEffectStyle="regular"
        colorScheme={scheme}
        style={[style, { borderRadius: radius }]}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View
      testID="glass"
      style={[
        style,
        {
          borderRadius: radius,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          backgroundColor: colors.surface,
        },
      ]}
    >
      {children}
    </View>
  );
}
