import { StyleSheet, View } from 'react-native';

import { categoryColour, tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import type { Look } from './looks';

/**
 * The symbol of a topic in its tinted square. Decorative, and not drawn at the accessibility text
 * sizes: the name beside it needs the whole width to keep its words whole.
 */
export function TopicIcon({ symbol, colour }: Look) {
  const theme = useTheme();
  if (useAccessibilityTextSize()) {
    return null;
  }
  const drawn = categoryColour(colour, theme.scheme, theme.colors.accent);
  return (
    <View
      style={[
        styles.square,
        {
          padding: theme.spacing.xs,
          borderRadius: theme.radius.tile,
          backgroundColor: tint(drawn, theme.colors.surface),
        },
      ]}
    >
      <Icon name={symbol} size="body" tintColor={drawn} />
    </View>
  );
}

const styles = StyleSheet.create({
  square: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
