import { View } from 'react-native';

import { CAPTURE_EXPLANATION } from '@/features/library/captureExplanation';
import { CopyGate } from '@/features/offline/CopyGate';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { formatToday } from '@/ui/dates';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { ReadingBlock } from './ReadingBlock';
import { ResumeCard } from './ResumeCard';
import { useToday } from './useToday';

/**
 * Aujourd'hui, the screen the app opens on: what there is to read, from the copy only. Each block
 * is independent, and absent when it has nothing to show (RG-100, RG-101).
 */
export function TodayScreen() {
  const theme = useTheme();
  const now = useNow();
  const today = useToday();
  const gate = useCopyGate(today.unavailable);

  return (
    <Screen testID="today-screen">
      <View style={{ gap: theme.spacing.xs }}>
        <ThemedText size="caption" weight="semibold" color="textMuted">
          {formatToday(now)}
        </ThemedText>
        <SyncLine />
      </View>
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : (
        <>
          <ResyncNotice />
          {today.value?.resume ? <ResumeCard entry={today.value.resume} /> : null}
          {today.value && today.value.reading.length > 0 ? (
            <ReadingBlock entries={today.value.reading} total={today.value.toRead} />
          ) : null}
          {today.settled && !today.value?.resume && !today.value?.reading.length ? (
            <StateMessage icon="checkmark" title="Rien à lire" text={CAPTURE_EXPLANATION} />
          ) : null}
        </>
      )}
    </Screen>
  );
}
