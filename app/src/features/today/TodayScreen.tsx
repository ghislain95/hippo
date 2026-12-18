import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { ToSendBlock } from '@/features/capture/ToSendBlock';
import { EditionBlock } from '@/features/edition/EditionBlock';
import { isToRead } from '@/features/edition/stories';
import { CopyGate } from '@/features/offline/CopyGate';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEditionOfDay } from '@/features/offline/useEditions';
import { BudgetAlert } from '@/features/settings/BudgetAlert';
import { useStats } from '@/features/settings/useStats';
import { formatToday, parisTime } from '@/ui/dates';
import { Screen } from '@/ui/Screen';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { CAPTURE_EXPLANATION } from './captureExplanation';
import { ReadingBlock } from './ReadingBlock';
import { ResumeCard } from './ResumeCard';
import { ReviewBlock } from './ReviewBlock';
import { useToday } from './useToday';

/**
 * Aujourd'hui, the screen the app opens on: the captures to send first (RG-06), then what the AI
 * filed since the last review, the morning edition (RG-122) and what there is to read, from the copy
 * only. Each block is independent, and absent when it has nothing to show (RG-70, RG-100, RG-101);
 * « Rien à lire » looks at the two reading blocks and at an edition to read. The budget alert reads
 * the statistics (RG-81, settings design D3).
 */
export function TodayScreen() {
  const theme = useTheme();
  const now = useNow();
  const today = useToday();
  const editions = useEditionOfDay(parisTime(now).date);
  const gate = useCopyGate(today.unavailable);
  const { stats } = useStats();
  const router = useRouter();
  const screen = useRef<ScrollViewInstance>(null);
  // Without the edition, the reader would be left below the end of the page; only a press animates.
  const [back, setBack] = useState({ times: 0, animated: false });
  const onFinished = useCallback(
    () => setBack(({ times }) => ({ times: times + 1, animated: true })),
    [],
  );
  const onChanged = useCallback(
    () => setBack(({ times }) => ({ times: times + 1, animated: false })),
    [],
  );

  return (
    <Screen ref={screen} testID="today-screen">
      <ScrollToTop screen={screen} when={back.times} animated={back.animated} />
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
          {editions.value ? (
            <EditionBlock
              now={now}
              held={editions.value}
              onFinished={onFinished}
              onChanged={onChanged}
            />
          ) : null}
          {today.value?.resume ? <ResumeCard entry={today.value.resume} /> : null}
          {today.value && today.value.reading.length > 0 ? (
            <ReadingBlock entries={today.value.reading} total={today.value.toRead} />
          ) : null}
          {today.settled &&
          !today.value?.resume &&
          !today.value?.reading.length &&
          (editions.answered || editions.unavailable) &&
          !isToRead(editions.value?.edition ?? null) ? (
            <StateMessage icon="checkmark" title="Rien à lire" text={CAPTURE_EXPLANATION} />
          ) : null}
        </>
      )}
    </Screen>
  );
}
