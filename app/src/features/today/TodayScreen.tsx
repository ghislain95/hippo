import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { ToSendBlock } from '@/features/capture/ToSendBlock';
import { EditionBlock } from '@/features/edition/EditionBlock';
import { PartFold } from '@/features/edition/PartFold';
import { isToRead } from '@/features/edition/stories';
import { CopyGate } from '@/features/offline/CopyGate';
import type { LibraryEntry } from '@/features/offline/queries';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useEditionOfDay } from '@/features/offline/useEditions';
import { BudgetAlert } from '@/features/settings/BudgetAlert';
import { useStats } from '@/features/settings/useStats';
import { StrokeScope } from '@/ui/art/InkStroke';
import { ThreadGap, ThreadScope } from '@/ui/art/InkThread';
import { formatToday, parisTime } from '@/ui/dates';
import { ElasticPage, ElasticReveal } from '@/ui/motion/ElasticReveal';
import { Fold } from '@/ui/motion/Fold';
import { RevealScope } from '@/ui/motion/Reveal';
import { Screen } from '@/ui/Screen';
import { ScrollToTop } from '@/ui/ScrollToTop';
import { StateMessage } from '@/ui/StateMessage';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useBring } from '@/ui/useBring';
import { useNow } from '@/ui/useNow';
import { useStillWhileOpening } from '@/ui/useStillWhileOpening';

import { BottleBlock } from './BottleBlock';
import { CAPTURE_EXPLANATION } from './captureExplanation';
import { ForgottenBlock } from './ForgottenBlock';
import { ReadingBlock } from './ReadingBlock';
import { ResumeBlock } from './ResumeBlock';
import { SceneClock } from './scene/SceneClock';
import { SceneStrip } from './scene/SceneStrip';
import { sceneText } from './scene/sceneText';
import { TodayScene } from './scene/TodayScene';
import { useBottle } from './useBottle';
import { usePageScroll } from './usePageScroll';
import { useToday } from './useToday';

const NONE: LibraryEntry[] = [];

/** How far the shadow of a row goes (points). */
const SHADOW = 16;

/**
 * Aujourd'hui, the screen the app opens on. Its scene says the review of the night when one waits
 * (RG-70); then come the captures to send (RG-06), the morning edition (RG-122), what there is to
 * read and an item forgotten (RG-151), from the copy only. Each block is independent, and absent
 * when it has nothing to show (RG-100, RG-101); « Rien à lire » looks at the two reading blocks and
 * at an edition to read. The budget alert reads the statistics (RG-81, settings design D3). An ink
 * thread links the blocks to read, in the rooms between them (living-today design D6), and a stroke is
 * drawn under their titles (touch-and-depth design D5); a fast scroll stretches all that is under the first
 * room (today-pile design D7). Some Sundays, a bottle on its sea unfolds a card right under it (RG-167).
 * Laid over the page, the strip of sea that stays at its top once the scene is passed.
 */
export function TodayScreen() {
  const theme = useTheme();
  const now = useNow();
  // An item and an event are read before what they open covers the page: a card would go, and the line
  // of the event turn grey, as they grow.
  const today = useStillWhileOpening(useToday(now));
  const editions = useStillWhileOpening(useEditionOfDay(parisTime(now).date));
  const gate = useCopyGate(today.unavailable);
  // What was held of the copy says nothing once it has gone.
  const bottle = useBottle(gate === 'content' ? (today.value?.bottle ?? null) : null, now);
  const { stats } = useStats();
  const router = useRouter();
  const screen = useRef<ScrollViewInstance>(null);
  // Without the edition, the reader would be left below the end of the page; only a press animates.
  const [back, setBack] = useState({ times: 0, animated: false });
  const { scene, reveals, thread, page, screen: scrolled, settle } = usePageScroll();
  // Without the rooms of the thread, the first block would go over what is above it.
  const still = useAccessibilityTextSize();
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

  const nothing = useNothing({
    toRead:
      today.value?.resume != null ||
      (today.value?.reading ?? NONE).length > 0 ||
      isToRead(editions.value?.edition ?? null),
    // Before the first copy, all is empty and nothing is known.
    known: gate === 'content' && today.settled && (editions.answered || editions.unavailable),
  });

  return (
    <RevealScope value={reveals}>
      <ThreadScope value={thread}>
        <StrokeScope page={page}>
          <ElasticPage page={page} bar={scene.bar} still={still}>
            <SceneClock>
              <Screen ref={screen} testID="today-screen" {...scrolled}>
                <ScrollToTop screen={screen} when={back.times} animated={back.animated} />
                <TodayScene
                  date={formatToday(now)}
                  text={
                    gate === 'blank'
                      ? undefined
                      : gate === 'content'
                        ? sceneText(today.value)
                        : null
                  }
                  scroll={scene}
                  bottle={bottle.held === null ? null : bottle}
                />
                <Fold
                  testID="today-bottle"
                  open={bottle.open}
                  gap={theme.spacing.lg}
                  bleed={SHADOW}
                >
                  {bottle.held === null ? null : <BottleBlock bottle={bottle.held} now={now} />}
                </Fold>
                <SyncLine />
                <Fold open={stats?.budget_reached === true} gap={theme.spacing.lg} bleed={SHADOW}>
                  <BudgetAlert onPress={() => router.navigate('/settings')} />
                </Fold>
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
                    <ResumeBlock entry={today.value?.resume ?? null} />
                    <ReadingBlock
                      entries={today.value?.reading ?? NONE}
                      total={today.value?.toRead ?? 0}
                      position={scene.position}
                    />
                    {today.value?.forgotten ? (
                      <>
                        <ThreadGap gap="lg" />
                        <ElasticReveal testID="today-forgotten">
                          <ForgottenBlock entry={today.value.forgotten} now={now} />
                        </ElasticReveal>
                      </>
                    ) : null}
                    {nothing === null ? null : (
                      <PartFold testID="nothing-to-read" open={nothing} gap={theme.spacing.lg}>
                        <ElasticReveal testID="today-empty" enters={false} onlyDown>
                          <StateMessage
                            icon="checkmark"
                            title="Rien à lire"
                            text={CAPTURE_EXPLANATION}
                          />
                        </ElasticReveal>
                      </PartFold>
                    )}
                  </>
                )}
              </Screen>
              {/* After the page, which the native screen looks for first. */}
              <SceneStrip scroll={scene} />
            </SceneClock>
          </ElasticPage>
        </StrokeScope>
      </ThreadScope>
    </RevealScope>
  );
}

/**
 * Whether there is nothing to read; null until it is known. While the copy is read again, the answer before
 * stays, or its message would leave and come back at each sync.
 */
function useNothing({ toRead, known }: { toRead: boolean; known: boolean }): boolean | null {
  const [before, setBefore] = useState<boolean | null>(null);
  const nothing = toRead ? false : known ? true : before;
  if (nothing !== before) {
    setBefore(nothing);
  }
  return nothing;
}
