import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritePending } from '@/features/classification/WritePending';
import { useTheme } from '@/ui/theme/useTheme';

import { useNewsSending } from './useNewsWrites';

/** A change answered sooner says nothing: the switch already shows it. */
const PATIENCE_MS = 300;

/**
 * « Envoi au serveur… » over the bottom of a screen while a change waits: in view wherever the
 * screen is scrolled, and moving nothing in it.
 */
export function SendingNotice() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  // The screens below stay mounted: one notice, read once by VoiceOver.
  const focused = useIsFocused();
  const sending = useNewsSending() && focused;
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (!sending) {
      return;
    }
    const timer = setTimeout(() => setLate(true), PATIENCE_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [sending]);

  if (!sending || !late) {
    return null;
  }
  return (
    <View pointerEvents="none" style={[styles.place, { bottom: bottom + theme.spacing.md }]}>
      <View
        style={[
          styles.notice,
          {
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.sm,
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <WritePending pending />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  notice: {
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '90%',
  },
});
