import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useSeen } from '@/features/navigation/useSeen';
import { movements, relayOf } from '@/ui/motion/movements';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useToastRoom } from '@/ui/Toast';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ResumeOffer } from './ResumeOffer';

type Offer = ComponentProps<typeof ResumeOffer>;

type Props = {
  /** « Reprendre à N % », at the left; above the button. Null once it is taken away. */
  offer: Offer | null;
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
  const { shown, leaves } = useLeavingOffer(offer);
  const empty = offer === null && button === null;
  useToastRoom(useSeen() ? over + (empty ? 0 : theme.spacing.sm + height) : 0);
  if (shown === null && button === null) {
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
      {shown === null ? null : <Coming offer={shown} leaves={leaves} />}
      {button === null ? null : <View style={styles.button}>{button}</View>}
    </View>
  );
}

/** The offer to draw: the one there is, or the last one while it goes. */
function useLeavingOffer(offer: Offer | null): { shown: Offer | null; leaves: boolean } {
  const reducedMotion = useReducedMotion();
  const [last, setLast] = useState(offer);
  if (offer !== null && offer !== last) {
    setLast(offer);
  }
  const leaves = offer === null && last !== null;
  useEffect(() => {
    if (!leaves) {
      return;
    }
    const timer = setTimeout(() => setLast(null), movements.enter.duration);
    return () => clearTimeout(timer);
  }, [leaves]);
  return { shown: offer ?? (reducedMotion ? null : last), leaves };
}

/** It comes up to its place, and goes back down: over the fiche, which does not move for it. */
function Coming({ offer, leaves }: { offer: Offer; leaves: boolean }) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      testID="fiche-offer"
      pointerEvents={leaves ? 'none' : 'auto'}
      accessibilityElementsHidden={leaves}
      style={[
        styles.offer,
        reducedMotion ? null : leaves ? relayOf('leaves', -1) : relayOf('comes', 1),
      ]}
    >
      <ResumeOffer {...offer} />
    </Animated.View>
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
