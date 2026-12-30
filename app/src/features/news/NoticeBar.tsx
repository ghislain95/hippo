import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritePending } from '@/features/classification/WritePending';
import { Icon } from '@/ui/Icon';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { useNewsNotice } from './NewsNotices';
import { useNewsSending } from './useNewsWrites';

/** A change answered sooner says nothing: the switch already shows it. */
const PATIENCE_MS = 300;

/**
 * Over the bottom of a screen, what was just done or could not be, else « Envoi au serveur… » while a
 * change waits: in view wherever the screen is scrolled, and moving nothing in it. It grows from its lower
 * edge, and goes back to it.
 */
export function NoticeBar() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  // The screens below stay mounted: one notice, read once by VoiceOver.
  const focused = useIsFocused();
  const sending = useNewsSending() && focused;
  const notice = useNewsNotice();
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

  const shown = focused && (notice !== null || (sending && late));
  return (
    <View pointerEvents="none" style={[styles.place, { bottom: bottom + theme.spacing.md }]}>
      <Fold testID="news-notice" open={shown} style={styles.middle}>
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
          {notice === null ? (
            <WritePending pending />
          ) : (
            // Read by VoiceOver when it is told.
            <View
              accessible
              accessibilityRole="text"
              style={[styles.told, { gap: theme.spacing.sm }]}
            >
              <Icon
                name={notice.done ? 'checkmark' : 'exclamationmark.triangle'}
                color={notice.done ? 'success' : 'warning'}
              />
              <ThemedText size="callout" style={styles.text}>
                {notice.text}
              </ThemedText>
            </View>
          )}
        </View>
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  middle: {
    alignItems: 'center',
  },
  told: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  text: {
    flexShrink: 1,
  },
  notice: {
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '90%',
  },
});
