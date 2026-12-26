import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';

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
import { StrokeScope } from '@/ui/art/InkStroke';
import { ThreadGap, ThreadScope } from '@/ui/art/InkThread';
import { formatToday, parisTime } from '@/ui/dates';
import { Reveal, RevealScope } from '@/ui/motion/Reveal';
import { Screen } from '@/ui/Screen';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { StateMessage } from '@/ui/StateMessage';
import { useBring } from '@/ui/useBring';
import { useNow } from '@/ui/useNow';
import { useStillWhileOpening } from '@/ui/useStillWhileOpening';

import { CAPTURE_EXPLANATION } from './captureExplanation';
import { ForgottenBlock } from './ForgottenBlock';
import { ReadingBlock } from './ReadingBlock';
import { ResumeCard } from './ResumeCard';
import { SceneClock } from './scene/SceneClock';
import { SceneStrip } from './scene/SceneStrip';
import { sceneText } from './scene/sceneText';
import { TodayScene } from './scene/TodayScene';
import { usePageScroll } from './usePageScroll';
import { useToday } from './useToday';

/**
 * Aujourd'hui, the screen the app opens on. Its scene says the review of the night when one waits
 * (RG-70); then come the captures to send (RG-06), the morning edition (RG-122), what there is to
 * read and an item forgotten (RG-151), from the copy only. Each block is independent, and absent
 * when it has nothing to show (RG-100, RG-101); « Rien à lire » looks at the two reading blocks and
 * at an edition to read. The budget alert reads the statistics (RG-81, settings design D3). An ink
 * thread links the blocks to read, in the rooms between them (living-today design D6), and a stroke is
 * drawn under their titles (touch-and-depth design D5). Laid over the page, the strip of sea that stays
 * at its top once the scene is passed.
 */
export function TodayScreen() {
  const now = useNow();
  // An item touched is « En cours » before its fiche covers the page, an event is read: a card would go,
  // and the line of the event turn grey, as they grow.
  const today = useStillWhileOpening(useToday(now));
  const editions = useStillWhileOpening(useEditionOfDay(parisTime(now).date));
  const gate = useCopyGate(today.unavailable);
  const { stats } = useStats();
  const router = useRouter();
  const screen = useRef<ScrollViewInstance>(null);
  // Without the edition, the reader would be left below the end of the page; only a press animates.
  const [back, setBack] = useState({ times: 0, animated: false });
  const { scene, reveals, thread, strokes, screen: scrolled, settle } = usePageScroll();
  const { greets } = scene;
  const bring = useBring(screen, settle);
  const onFinished = useCallback(() => {
    settle();
    greets.set(true);
    setBack(({ times }) => ({ times: times + 1, animated: true }));
  }, [settle, greets]);
  const onChanged = useCallback(() => {
    settle();
    setBack(({ times }) => ({ times: times + 1, animated: false }));
  }, [settle]);

  return (
    <RevealScope value={reveals}>
      <ThreadScope value={thread}>
        <StrokeScope page={strokes}>
          <SceneClock>
            <Screen ref={screen} testID="today-screen" {...scrolled}>
              <ScrollToTop screen={screen} when={back.times} animated={back.animated} />
              <TodayScene
                date={formatToday(now)}
                text={
                  gate === 'blank' ? undefined : gate === 'content' ? sceneText(today.value) : null
                }
                scroll={scene}
              />
              <SyncLine />
              {stats?.budget_reached ? (
                <BudgetAlert onPress={() => router.navigate('/settings')} />
              ) : null}
              {/* Outside the gate: a capture made before the first sync is shown too. */}
              <ToSendBlock />
              {gate !== 'content' ? (
                <CopyGate gate={gate} />
              ) : (
                <>
                  <ResyncNotice />
                  {editions.value ? (
                    <EditionBlock
                      now={now}
                      held={editions.value}
                      onFinished={onFinished}
                      onChanged={onChanged}
                      bring={bring}
                    />
                  ) : null}
                  {today.value?.resume ? (
                    <>
                      <ThreadGap gap="lg" />
                      <Reveal testID="today-resume">
                        {/* Keyed: a fiche never goes back into the card of another item. */}
                        <ResumeCard
                          key={today.value.resume.summary.id}
                          entry={today.value.resume}
                        />
                      </Reveal>
                    </>
                  ) : null}
                  {today.value && today.value.reading.length > 0 ? (
                    <>
                      <ThreadGap gap="lg" />
                      <ReadingBlock entries={today.value.reading} total={today.value.toRead} />
                    </>
                  ) : null}
                  {today.value?.forgotten ? (
                    <>
                      <ThreadGap gap="lg" />
                      <Reveal testID="today-forgotten">
                        <ForgottenBlock entry={today.value.forgotten} now={now} />
                      </Reveal>
                    </>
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
            {/* After the page, which the native screen looks for first. */}
            <SceneStrip scroll={scene} />
          </SceneClock>
        </StrokeScope>
      </ThreadScope>
    </RevealScope>
  );
}
