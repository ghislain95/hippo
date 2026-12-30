import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useMornings } from '@/features/offline/useEditions';
import { formatDateAlone, parisTime } from '@/ui/dates';
import { Icon } from '@/ui/Icon';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { Pressable } from '@/ui/motion/Pressable';
import { RaisedGroup } from '@/ui/RaisedGroup';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { pastMornings } from './shown';
import { editionTexts, eventCount } from './texts';

/** « Matins précédents » (RG-124): the mornings of the last seven days but the one Aujourd'hui shows. */
export function PastEditionsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const now = useNow();
  const { value, unavailable } = useMornings(parisTime(now).date);
  const gate = useCopyGate(unavailable);
  const mornings = value === undefined ? null : pastMornings(now, value);

  return (
    <Screen testID="past-editions-screen">
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : mornings === null ? null : mornings.length === 0 ? (
        <StateMessage icon="newspaper" title={editionTexts.noPastMorning} />
      ) : (
        <EntranceScope>
          <RaisedGroup>
            {mornings.map(({ date, events }, index) => {
              const day = formatDateAlone(date) ?? date;
              return (
                <Entrance key={date} order={index}>
                  <Pressable
                    testID="past-morning"
                    accessibilityRole="button"
                    accessibilityLabel={`${day}, ${eventCount(events)}`}
                    onPress={() =>
                      router.navigate({ pathname: '/editions/[date]', params: { date } })
                    }
                    style={({ pressed }) => [
                      styles.row,
                      {
                        gap: theme.spacing.md,
                        minHeight: theme.sizes.target,
                        paddingHorizontal: theme.spacing.lg,
                        paddingVertical: theme.spacing.md,
                        borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                        borderTopColor: theme.colors.border,
                        backgroundColor: pressed ? theme.colors.border : undefined,
                      },
                    ]}
                  >
                    <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
                      <ThemedText>{day}</ThemedText>
                      <ThemedText size="caption" color="textMuted">
                        {eventCount(events)}
                      </ThemedText>
                    </View>
                    <Icon name="chevron.right" />
                  </Pressable>
                </Entrance>
              );
            })}
          </RaisedGroup>
        </EntranceScope>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
});
