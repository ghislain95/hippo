import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSeen } from '@/features/navigation/useSeen';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';

type Props = {
  /** « Reprendre à N % », at the left; above the button at the accessibility text sizes. */
  offer: ReactNode;
  /** The button « Sommaire », at the right; in the bar of the fiche when there is one. */
  button: ReactNode;
  /** The height of the bar laid over the bottom of the fiche, which this is above. */
  over: number;
};

/**
 * What is laid over the bottom of a fiche, above the tab bar (fiche-redesign design D1): nothing in
 * the content depends on its coming nor on its leaving. Around it, touches go to the fiche. Drawn
 * after the scroll view, which the native screen looks for first.
 */
export function FicheFooter({ offer, button, over }: Props) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  // In a tab, the inset counts the tab bar (conventions-app, « Routes et navigation »).
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const empty = offer === null && button === null;
  useToastRoom(useSeen() ? over + (empty ? 0 : theme.spacing.sm + height) : 0);
  if (empty) {
    return null;
  }
  return (
    <View
      testID="fiche-footer"
      pointerEvents="box-none"
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={[
        styles.footer,
        stacked ? styles.stacked : styles.row,
        {
          bottom: bottom + over + theme.spacing.sm,
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
        },
      ]}
    >
      {offer === null ? null : <View style={styles.offer}>{offer}</View>}
      {button === null ? null : <View style={styles.button}>{button}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  stacked: {
    alignItems: 'flex-start',
  },
  offer: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  button: {
    alignSelf: 'flex-end',
    marginLeft: 'auto',
  },
});
