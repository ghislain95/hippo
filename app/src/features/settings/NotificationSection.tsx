import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { useMorningNotification } from '@/features/notification/MorningNotifications';
import { openIosSettings } from '@/features/notification/notifier';
import { hourText } from '@/features/notification/plan';
import { notificationSettingsTexts as texts } from '@/features/notification/texts';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsValueRow } from './GesturesSection';

/**
 * « Notification du matin » (RG-135, morning-notification design D9): the switch, on when the
 * choice is on and iOS allows; the hour while on, opening its sheet. Refused in iOS, the switch is
 * off and disabled, and a line opens the iOS Settings. Works offline: nothing goes to the server.
 */
export function NotificationSection() {
  const theme = useTheme();
  const router = useRouter();
  const { choice, permission, turn } = useMorningNotification();
  const refused = permission === 'denied';
  const on = choice !== null && choice.on && permission === 'granted';
  return (
    <RowGroup title={texts.title} footnote={refused ? texts.refused : texts.note}>
      <View
        style={[
          styles.row,
          {
            columnGap: theme.spacing.md,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.sm,
          },
        ]}
      >
        {/* Read once, by the switch. */}
        <ThemedText accessible={false} color={refused ? 'textMuted' : 'text'} style={styles.label}>
          {texts.switchLabel}
        </ThemedText>
        <Switch
          testID="morning-switch"
          accessibilityRole="switch"
          accessibilityLabel={texts.switchLabel}
          value={on}
          trackColor={{ true: theme.colors.accent }}
          disabled={refused || choice === null || permission === null}
          onValueChange={(next) => void turn(next)}
        />
      </View>
      {on && choice !== null ? (
        <SettingsValueRow
          label={texts.hour}
          value={hourText(choice.minutes)}
          disabledBecause={null}
          onPress={() => router.navigate('/notification-hour')}
        />
      ) : null}
      {refused ? (
        <Pressable
          accessibilityRole="link"
          accessibilityHint={texts.openSettingsHint}
          onPress={openIosSettings}
          style={({ pressed }) => ({
            minHeight: theme.sizes.target,
            justifyContent: 'center',
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
            backgroundColor: pressed ? theme.colors.border : undefined,
          })}
        >
          <ThemedText color="accent">{texts.openSettings}</ThemedText>
        </Pressable>
      ) : null}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  label: {
    flexShrink: 1,
  },
});
