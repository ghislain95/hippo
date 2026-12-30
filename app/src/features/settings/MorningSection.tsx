import { useRouter } from 'expo-router';
import { Pressable, Switch, View } from 'react-native';

import { NewsRow } from '@/features/news/NewsRow';
import { useMorningNotification } from '@/features/notification/MorningNotifications';
import { openIosSettings } from '@/features/notification/notifier';
import { hourText } from '@/features/notification/plan';
import { notificationSettingsTexts as texts } from '@/features/notification/texts';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsIcon, UnfoldedIcon } from './SettingsIcon';
import { RowWords, useRowStyle } from './SettingsRow';
import { SettingsValueRow } from './SettingsValueRow';
import { NEWS_ROW, sectionTexts } from './texts';
import { UnfoldedRows } from './UnfoldingRow';

/** « Le matin »: the notification of the edition (RG-135), then the way to the watch (RG-126). */
export function MorningSection() {
  const router = useRouter();
  const { permission } = useMorningNotification();
  return (
    <RowGroup
      title={sectionTexts.morning}
      footnote={permission === 'denied' ? texts.refused : texts.note}
    >
      <NotificationRow key="notification" />
      <NewsRow
        key="news"
        leading={<SettingsIcon icon="newspaper" colour="Bleu" />}
        name={NEWS_ROW}
        label={NEWS_ROW}
        // Closes the sheet and opens the page in Aujourd'hui, as a failure does.
        onPress={() => router.dismissTo('/(tabs)/(today)/news')}
      />
    </RowGroup>
  );
}

/**
 * The switch, on when the choice is on and iOS allows (morning-notification design D9); the hour under it
 * while on, opening its sheet. Refused in iOS, the switch is off and disabled, and a line opens the iOS
 * Settings. Works offline: nothing goes to the server.
 */
function NotificationRow() {
  const theme = useTheme();
  const row = useRowStyle();
  const router = useRouter();
  const { choice, permission, turn } = useMorningNotification();
  const refused = permission === 'denied';
  const on = choice !== null && choice.on && permission === 'granted';
  return (
    <View>
      <View style={[row, { paddingVertical: theme.spacing.sm }]}>
        <SettingsIcon icon="bell" colour="Corail" />
        <RowWords>
          {/* Read once, by the switch. */}
          <ThemedText accessible={false} color={refused ? 'textMuted' : 'text'}>
            {texts.switchLabel}
          </ThemedText>
        </RowWords>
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
      <Fold testID="hour-fold" open={on}>
        {choice === null ? null : (
          <UnfoldedRows>
            <SettingsValueRow
              icon={<UnfoldedIcon icon="clock" />}
              label={texts.hour}
              value={hourText(choice.minutes)}
              onPress={() => router.navigate('/notification-hour')}
            />
          </UnfoldedRows>
        )}
      </Fold>
      <Fold testID="refused-fold" open={refused}>
        <UnfoldedRows>
          <Pressable
            accessibilityRole="link"
            accessibilityHint={texts.openSettingsHint}
            onPress={openIosSettings}
            style={({ pressed }) => [
              row,
              { backgroundColor: pressed ? theme.colors.border : undefined },
            ]}
          >
            <UnfoldedIcon icon="gear" />
            <RowWords>
              <ThemedText color="accent">{texts.openSettings}</ThemedText>
            </RowWords>
          </Pressable>
        </UnfoldedRows>
      </Fold>
    </View>
  );
}
