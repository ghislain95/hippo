import { Stack, useRouter } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { useMorningNotification } from '@/features/notification/MorningNotifications';
import { HOUR_CHOICES, hourText } from '@/features/notification/plan';
import { notificationSettingsTexts as texts } from '@/features/notification/texts';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { FormSection } from '@/ui/FormSection';
import { HeaderButton } from '@/ui/HeaderButton';
import { useTheme } from '@/ui/theme/useTheme';

/**
 * The hour of the morning notification (RG-135, morning-notification design D8, D9): the twelve
 * half-hours from 5:30 to 11:00, the kept one checked. A touch keeps it on the iPhone, plans the
 * notifications at it and closes the sheet; nothing goes to the server.
 */
export function NotificationHourSheet() {
  const theme = useTheme();
  const router = useRouter();
  const close = useCloseSheet();
  const { choice, setHour } = useMorningNotification();

  const choose = async (minutes: number) => {
    if (minutes !== choice?.minutes) {
      await setHour(minutes);
    }
    close();
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: texts.hourSheetTitle,
          headerLeft: () => <HeaderButton label="Annuler" onPress={() => router.back()} />,
          headerRight: () => null,
        }}
      />
      <ScrollView
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
      >
        {choice === null ? null : (
          <FormSection>
            <View testID="hour-choices">
              {HOUR_CHOICES.map((minutes) => (
                <ChoiceRow
                  key={minutes}
                  label={hourText(minutes)}
                  selected={minutes === choice.minutes}
                  onPress={() => void choose(minutes)}
                />
              ))}
            </View>
          </FormSection>
        )}
      </ScrollView>
    </>
  );
}
