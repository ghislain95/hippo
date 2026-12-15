import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { ToSendBlock } from '@/features/capture/ToSendBlock';
import { CAPTURE_EXPLANATION } from '@/features/library/captureExplanation';
import { CopyGate } from '@/features/offline/CopyGate';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { BudgetAlert } from '@/features/settings/BudgetAlert';
import { useStats } from '@/features/settings/useStats';
import { formatToday } from '@/ui/dates';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { ReadingBlock } from './ReadingBlock';
import { ResumeCard } from './ResumeCard';
import { ReviewBlock } from './ReviewBlock';
import { useToday } from './useToday';

/**
 * Aujourd'hui, the screen the app opens on: the captures to send first (RG-06), then what the AI
 * filed since the last review and what there is to read, from the copy only. Each block is
 * independent, and absent when it has nothing to show (RG-70, RG-100, RG-101); « Rien à lire »
 * looks at the two reading blocks only. The budget alert, under the sync line, reads the
 * statistics (RG-81, settings design D3).
 */
export function TodayScreen() {
  const theme = useTheme();
  const now = useNow();
  const today = useToday();
  const gate = useCopyGate(today.unavailable);
  const { stats } = useStats();
  const router = useRouter();

  return (
    <Screen testID="today-screen">
      <View style={{ gap: theme.spacing.xs }}>
        <ThemedText size="caption" weight="semibold" color="textMuted">
          {formatToday(now)}
        </ThemedText>
        <SyncLine />
      </View>
      {stats?.budget_reached ? <BudgetAlert onPress={() => router.navigate('/settings')} /> : null}
      {/* Outside the gate: a capture made before the first sync is shown too. */}
      <ToSendBlock />
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : (
        <>
          <ResyncNotice />
          {today.value?.review ? <ReviewBlock counts={today.value.review} /> : null}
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
