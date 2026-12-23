import { Stack, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ScrollView,
  StyleSheet,
  type ScrollViewInstance,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { correctionHref } from '@/features/classification';
import { WritePending } from '@/features/classification/WritePending';
import { CoverImage } from '@/features/covers/CoverImage';
import type { Cover } from '@/features/covers/coverOf';
import { CopyGate } from '@/features/offline/CopyGate';
import type { FicheEntry } from '@/features/offline/queries';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { Button } from '@/ui/Button';
import { categoryColour } from '@/ui/colour';
import { ProgressBar } from '@/ui/ProgressBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { AnalysisState } from './AnalysisState';
import { Annotations } from './Annotations';
import { annotationsHref } from './AnnotationsSheet';
import { FicheMenu, type FicheMenuProps } from './FicheMenu';
import { FicheHeader } from './FicheHeader';
import { FicheNotices } from './FicheNotices';
import { ItemImage } from './ItemImage';
import { ItemText } from './ItemText';
import { ficheActions, type FicheActionKey } from './menu';
import { analysisStateOf, noticesOf } from './notices';
import { OpenOriginal } from './OpenOriginal';
import { ResumeOffer } from './ResumeOffer';
import { machineTextsOf, reelSourcesOf, sourcesText, waitingHint } from './sources';
import { FicheTemplate } from './templates/FicheTemplate';
import {
  actionTexts,
  analysisCostText,
  GONE,
  menuTexts,
  plainSpaces,
  readingTexts,
  readLabel,
} from './texts';
import { transcriptHref } from './TranscriptSheet';
import { useFicheActions, type FicheActions } from './useFicheActions';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { useReadingPosition, type Reading } from './useReadingPosition';
import { useSteadyCover } from './useSteadyCover';

/** What a bar laid at the bottom of the fiche is given. */
export type FicheBarProps = {
  itemId: string;
  /** Opens the sheet « Corriger », which is not leaving the fiche. */
  onCorrect: () => void;
  /** Laid over the bottom of the screen; at the accessibility text sizes, it ends the fiche. */
  fixed: boolean;
  /** Fixed, its height is left free under the fiche, and does not count as seen. */
  onLayout: (event: LayoutChangeEvent) => void;
};

type Props = {
  id: string;
  /** At the bottom of the fiche of an item the copy holds. */
  bar?: ComponentType<FicheBarProps>;
};

/**
 * The fiche of an item (E1 to G6, design D9): one scroll view, with the offer to resume, the image
 * or the cover, the header, the notices, the template (or why there is none), « Lu ✓ », the notes,
 * the original, the transcript and the sources of a reel, and the cost; the reading progress is
 * laid over it, under the native bar, and `bar` at its bottom, or after the cost with large texts.
 */
export function FicheScreen({ id, bar: Bar }: Props) {
  const theme = useTheme();
  const fiche = useFicheEntry(id);
  const gate = useCopyGate(fiche.unavailable);
  const entry = gate === 'content' ? (fiche.value ?? null) : null;
  const item = entry?.item ?? null;
  const analyzedAt = item?.analyzed_at ?? null;
  const reading = useMemo<Reading>(
    () =>
      item === null || !hasFiche(item) || analyzedAt === null
        ? null
        : { analyzedAt, status: item.read_status, progress: item.read_progress },
    [item, analyzedAt],
  );
  const cover = useSteadyCover(item, reading !== null && fiche.settled);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const barFixed = !useAccessibilityTextSize();
  const covered = Bar === undefined || item === null || !barFixed ? 0 : bottomBarHeight;
  const position = useReadingPosition(id, reading, gate === 'content' && fiche.settled, scrollRef, {
    coveredBottom: covered,
  });
  const actions = useFicheActions(id, position.stop);
  const writes = useItemWrites();
  const router = useRouter();
  const [titleBottom, setTitleBottom] = useState<number | null>(null);
  const [titleShown, setTitleShown] = useState(false);
  const barHeight = useHeaderHeight();

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    position.onScroll(event);
    const { contentOffset } = event.nativeEvent;
    const shown = titleBottom !== null && contentOffset.y + barHeight > titleBottom;
    if (shown !== titleShown) {
      setTitleShown(shown);
    }
  };
  const onHeaderLayout = (event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setTitleBottom(y + height);
  };

  /** A sheet of the fiche itself: going there is not leaving the fiche. Two presses open one. */
  const openSheet = (href: Href) => {
    position.openSheet();
    router.navigate(href);
  };

  const bottomBar =
    Bar === undefined || item === null ? null : (
      <Bar
        itemId={id}
        fixed={barFixed}
        onCorrect={() => openSheet(correctionHref(id))}
        onLayout={(event) => setBottomBarHeight(event.nativeEvent.layout.height)}
      />
    );

  const colour = categoryColour(entry?.category?.color, theme.scheme, theme.colors.accent);

  let menu: FicheMenuProps | null = null;
  if (item !== null) {
    const pinned = item.is_pinned;
    const read = item.read_status === 'read';
    // Rejects only when the copy is unavailable: the screen already says so.
    const ignore = () => undefined;
    const handlers: Record<FicheActionKey, () => void> = {
      pin: () => void writes.setPinned(id, !pinned).catch(ignore),
      annotate: () => openSheet(annotationsHref(id)),
      read: () => {
        if (read) {
          // A forced Non lu: nothing is recorded until the fiche is opened again (RG-76).
          position.stop();
        }
        void writes.forceReadStatus(id, read ? 'to_read' : 'read').catch(ignore);
      },
      correct: () => openSheet(correctionHref(id)),
      retry: actions.retry,
      analyze: actions.analyze,
      delete: actions.delete,
    };
    menu = {
      pin: { title: pinned ? menuTexts.unpin : menuTexts.pin, pinned, onPress: handlers.pin },
      actions: ficheActions({ item, offline: fiche.offline }).map((action) => ({
        ...action,
        onPress: action.disabled ? ignore : handlers[action.key],
      })),
    };
  }

  return (
    <>
      <Stack.Screen options={{ title: titleShown && item !== null ? item.title : '' }} />
      {menu === null ? null : <FicheMenu pin={menu.pin} actions={menu.actions} />}
      <ScrollView
        ref={scrollRef}
        testID="fiche-scroll"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // « Reprendre » may stop above the zero offset, under the header: React Native would stop it
        // at zero, further in the fiche.
        scrollToOverflowEnabled
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={position.onScrollBeginDrag}
        onLayout={position.onLayout}
        contentContainerStyle={[
          styles.content,
          {
            gap: theme.spacing.lg,
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: theme.spacing.xxl + covered,
          },
        ]}
      >
        {/* The progress bar covers the top of the content at rest: its height is left free. */}
        <View style={{ paddingTop: reading === null ? 0 : theme.sizes.thinBar }}>
          {position.offer === null ? null : (
            <ResumeOffer
              percent={position.offer}
              onResume={position.acceptOffer}
              onDismiss={position.dismissOffer}
              onLayout={position.onOfferLayout}
            />
          )}
        </View>
        {gate !== 'content' ? (
          <CopyGate gate={gate} />
        ) : entry !== null ? (
          <FicheContent
            entry={entry}
            cover={cover}
            offline={fiche.offline}
            actions={actions}
            onAnnotate={() => openSheet(annotationsHref(id))}
            onOpenSheet={openSheet}
            percent={position.percent}
            onHeaderLayout={onHeaderLayout}
            onTemplateLayout={position.onTemplateLayout}
          />
        ) : fiche.settled ? (
          <ThemedText>{GONE}</ThemedText>
        ) : null}
        {barFixed ? null : bottomBar}
      </ScrollView>
      {/* Not a sticky child: React Native would stick it behind the native bar, whose height it
          does not know. After the scroll view, which the native screen looks for first. */}
      <View
        testID="fiche-progress"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        accessibilityValue={{ min: 0, max: 100, now: position.percent }}
        pointerEvents="none"
        style={[styles.progress, { top: barHeight }]}
      >
        {reading === null ? null : (
          <ProgressBar percent={position.percent} colour={colour} height="thinBar" />
        )}
      </View>
      {barFixed ? bottomBar : null}
    </>
  );
}

function hasFiche(item: FicheEntry['item']): boolean {
  return item.fiche !== undefined && item.fiche !== null;
}

type ContentProps = {
  entry: FicheEntry;
  /** Not the item's at any time: `useSteadyCover`. */
  cover: Cover | null;
  offline: boolean;
  actions: FicheActions;
  onAnnotate: () => void;
  onOpenSheet: (href: Href) => void;
  percent: number;
  onHeaderLayout: (event: LayoutChangeEvent) => void;
  onTemplateLayout: (event: LayoutChangeEvent) => void;
};

/**
 * What the fiche shows of a known item; a fragment: each part is a child of the scroll view, so
 * that the template's layout gives its bottom in the content (design D12).
 */
function FicheContent({
  entry,
  cover,
  offline,
  actions,
  onAnnotate,
  onOpenSheet,
  percent,
  onHeaderLayout,
  onTemplateLayout,
}: ContentProps) {
  const { item } = entry;
  const [asset] = item.assets;
  const analysis = analysisStateOf(item, { offline });
  const withFiche = hasFiche(item);
  const analyzing = actions.pending === 'analyze';
  // Absent from an item an older server answered, its screen from one synced before the screens.
  const reelSources = reelSourcesOf(item);
  const machineTexts = machineTextsOf(reelSources);
  return (
    <>
      {item.kind === 'image' && asset !== undefined ? (
        <ItemImage asset={asset} label={item.title} />
      ) : null}
      <CoverImage cover={cover} kind={item.kind} place="fiche" />
      <FicheHeader
        entry={entry}
        showPending={offline && entry.pendingCount > 0}
        readLabel={withFiche && item.read_status === 'in_progress' ? readLabel(percent) : null}
        onOpenSheet={onOpenSheet}
        onLayout={onHeaderLayout}
      />
      <WritePending
        pending={actions.pending !== null}
        text={analyzing ? actionTexts.analyzing : undefined}
        hint={analyzing ? waitingHint(item) : null}
      />
      <FicheNotices notices={noticesOf(item)} />
      {analysis === null ? null : (
        <AnalysisState
          state={analysis}
          onAction={(key) => {
            if (key === 'retry') {
              actions.retry();
            } else if (withFiche) {
              actions.analyze();
            } else {
              actions.analyzeFirst();
            }
          }}
        />
      )}
      {withFiche ? (
        <View testID="fiche-template" onLayout={onTemplateLayout}>
          <FicheTemplate fiche={item.fiche} itemId={item.id} onOpenSheet={onOpenSheet} />
        </View>
      ) : null}
      {item.read_status === 'read' ? <ReadMark /> : null}
      <Annotations annotations={item.annotations} onEdit={onAnnotate} />
      <ItemText item={item} />
      {item.url === null ? null : <OpenOriginal url={item.url} />}
      {machineTexts === null ? null : (
        <Button
          label={machineTexts.open}
          kind="secondary"
          onPress={() => onOpenSheet(transcriptHref(item.id))}
        />
      )}
      <QuietLine text={withFiche && reelSources !== null ? sourcesText(reelSources) : null} />
      {/* Absent from an older server's item, as the sources. */}
      <AnalysisCost microUsd={item.analysis_cost_micro_usd ?? null} />
    </>
  );
}

/** « Lu ✓ » below the template once the item is read (E4, RG-75). */
function ReadMark() {
  return (
    <ThemedText
      color="success"
      weight="semibold"
      accessibilityLabel={readingTexts.readLabel}
      style={styles.centred}
    >
      {readingTexts.read}
    </ThemedText>
  );
}

/** What the item has cost (RG-105): the last line of the fiche, nothing without a figure. */
function AnalysisCost({ microUsd }: { microUsd: number | null }) {
  return <QuietLine text={microUsd === null ? null : analysisCostText(microUsd)} />;
}

/** A line about the fiche itself, at its end; nothing without a text. */
function QuietLine({ text }: { text: string | null }) {
  if (text === null) {
    return null;
  }
  return (
    <ThemedText
      size="caption"
      color="textMuted"
      accessibilityLabel={plainSpaces(text)}
      style={styles.centred}
    >
      {text}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  centred: {
    textAlign: 'center',
  },
  progress: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
