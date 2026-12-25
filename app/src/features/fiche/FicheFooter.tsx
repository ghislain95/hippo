import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSeen } from '@/features/navigation/useSeen';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';

type Props = {
  /** « Reprendre à N % », at the left; above the button. */
  offer: ReactNode;
  /** The reading bar, round, at the right: at the accessibility text sizes, where no bar floats. */
  button: ReactNode;
  /** The height of the bar floating over the bottom of the fiche, which this is above. */
  over: number;
};

/**
 * What is laid over the bottom of a fiche, above its bar (fiche-redesign design D1): nothing in
 * the content depends on its coming nor on its leaving. Around it, touches go to the fiche. Drawn
 * after the scroll view, which the native screen looks for first.
 */
export function FicheFooter({ offer, button, over }: Props) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  const bottom = useBottomInset();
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
