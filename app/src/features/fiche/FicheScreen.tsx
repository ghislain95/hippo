import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import {
  StyleSheet,
  View,
  type ScrollViewInstance,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { correctHref } from '@/features/classification';
import { WritePending } from '@/features/classification/WritePending';
import { FicheCover } from '@/features/covers/FicheCover';
import { useSeen } from '@/features/navigation/useSeen';
import { CopyGate } from '@/features/offline/CopyGate';
import { shownFiche } from '@/features/offline/passages';
import type { FicheEntry } from '@/features/offline/queries';
import { isRead, PLACE_THRESHOLD } from '@/features/offline/reading';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { StrokeScope } from '@/ui/art/InkStroke';
import { Button } from '@/ui/Button';
import { categoryColour } from '@/ui/colour';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { useBarControlSize, useBarHeight } from '@/ui/glass/measures';
import { PageFade } from '@/ui/glass/PageFade';
import { isOpenable } from '@/ui/links';
import { ClosingWatch } from '@/ui/motion/ClosingWatch';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { Fold } from '@/ui/motion/Fold';
import { InkScope } from '@/ui/motion/Inked';
import { Reveal, RevealScope, useReveals } from '@/ui/motion/Reveal';
import { useFollowedScroll, type ScrollDistance } from '@/ui/motion/scroll';
import { useAccessibilityTextSize } from '@/ui/textScale';
import type { SpokenAction } from '@/ui/menuAccessibility';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useWithoutTabs } from '@/ui/tabBar';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ClosesFromEdge } from '@/ui/zoom';

import { AnalysisState } from './AnalysisState';
import { AnchorsContext, useAnchors } from './Anchor';
import { Annotations } from './Annotations';
import { annotationsHref } from './AnnotationsSheet';
import { BarTitle } from './BarTitle';
import { countOf, TOP } from './contents';
import { countPassages, NOTED_TITLE } from './editing/passageRows';
import { PassagesContext } from './editing/passagesContext';
import { frameIn } from './editing/place';
import { barIsAway, useLift } from './editing/useLift';
import { FicheFooter } from './FicheFooter';
import { FicheLayer } from './FicheLayer';
import { FinishButton } from './FinishButton';
import { FicheMenu, type FicheMenuProps } from './FicheMenu';
import { FicheHeader } from './FicheHeader';
import { FicheNotices } from './FicheNotices';
import { FichePeek, type InkPlace } from './FichePeek';
import { ItemImage } from './ItemImage';
import { ItemText } from './ItemText';
import { TitleActionsContext, TitleChangeContext } from './ItemTitle';
import { createLive, type Live } from './live';
import { ficheActions, type FicheActionKey } from './menu';
import { analysisStateOf, noticesOf } from './notices';
import { markOpened, wasOpened } from './openedFiches';
import { noteHref } from './NoteSheet';
import { NoteAdded, NoteLeftOut } from './NoteTexts';
import { OpenOriginal } from './OpenOriginal';
import { OriginLine } from './OriginLine';
import { ReadingBar } from './ReadingBar';
import { ReadingProgress } from './ReadingProgress';
import { RelatedFiches } from './RelatedFiches';
import { RequestBlocks } from './RequestBlocks';
import { NextBlock, type EndActions } from './NextBlock';
import { machineTextsOf, reelSourcesOf, sourcesText, waitingHint } from './sources';
import { FicheTemplate } from './templates/FicheTemplate';
import { SectionTitle } from './templates/SectionTitle';
import {
  actionTexts,
  analysisCostText,
  contentsTexts,
  endTexts,
  GONE,
  isShown,
  menuTexts,
  NOTED_BY_YOU,
  originalTexts,
  plainSpaces,
  readingTexts,
  resumeLabel,
} from './texts';
import { transcriptHref } from './TranscriptSheet';
import { useContents } from './useContents';
import { useContentsOf } from './useContentsOf';
import { useFicheActions, type FicheActions } from './useFicheActions';
import { useFicheStrokes } from './useFicheStrokes';
import { useFinished } from './useFinished';
import { useFocusBack } from './useFocusBack';
import { usePassageChange } from './usePassageChange';
import { useFicheEntry } from '@/features/offline/useFicheEntry';
import { usePeek } from './usePeek';
import { useReadingPosition, type Reading } from './useReadingPosition';
import { useSteadyCover, type FicheTop } from './useSteadyCover';
import { useTitleChange } from './useTitleChange';
import { WebSupplement } from './WebSupplement';
import { WordsLeft } from './WordsLeft';

/** What a bar laid at the bottom of the fiche is given. */
export type FicheBarProps = {
  itemId: string;
  /** Opens the sheet « Corriger », which is not leaving the fiche. */
  onCorrect: () => void;
  /** Floating over the bottom of the screen; at the accessibility text sizes, it ends the fiche. */
  fixed: boolean;
  /** Fixed, what stands at its right: the reading bar, round; null without one. */
  aside: ReactNode;
  /** Fixed, it has left the fiche, which stays (`FloatingBar`): a passage of it is being written. */
  gone: boolean;
  /** Fixed, its height, as `FloatingBar` tells it: left free under the fiche, it is not seen. */
  onHeight: (height: number) => void;
  /** Fixed, where its button in ink is, at each layout: the mascot comes from behind it. */
  onInk: (place: InkPlace) => void;
};

type Props = {
  id: string;
  /** At the bottom of the fiche of an item the copy holds. */
  bar?: ComponentType<FicheBarProps>;
  /** It grew from a card (`ui/zoom`): pulling the fiche down closes it. */
  zoomed?: boolean;
};

/**
 * The fiche of an item (E1 to G6, design D9): one scroll view, with its image, its cover or its ink
 * pattern, the header, where the fiche comes from, what the capture note adds, the notices, the template
 * (or why there is none), what the note left out, « Lu ✓ », what the note asked to search and to compare,
 * what was found on the web, the user's other fiches, what they noted, the original and the transcript,
 * « Et maintenant ? », the sources of a reel, and the cost. Floating at its bottom: the reading bar and
 * « J'ai lu », or `bar` with the reading bar, round, beside its buttons, and above them the offer to
 * resume. Over all of it, the title or the passage lifted (`FicheLayer`). With large texts `bar` ends the fiche
 * instead, and the reading bar is round in a corner. A fiche without a reading bar has its progress under the
 * native bar.
 */
export function FicheScreen({ id, bar: Bar, zoomed = false }: Props) {
  /** It goes back into its card: what is under it has its tabs. */
  const [closing, setClosing] = useState(false);
  // One reads here, whatever it then shows.
  useWithoutTabs(useSeen() && !closing);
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
  const { image, cover } = useSteadyCover(item, reading !== null && fiche.settled);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const [bottomBarHeight, setBottomBarHeight] = useBarHeight();
  const contents = useContentsOf(entry);
  const count = countOf(contents);
  const barFixed = !useAccessibilityTextSize();
  const hasBar = Bar !== undefined && item !== null;
  /** « J'ai lu » and « Et maintenant ? »: `bar` has its own words for a fiche of the review (RG-162). */
  const finishes = Bar === undefined && reading !== null;
  /** Something floats over the bottom of the fiche: what is under it is not seen. */
  const floats = barFixed && (hasBar || finishes || count !== null);
  const covered = floats ? bottomBarHeight : 0;
  const barHeight = useHeaderHeight();
  const { ref: followedRef, position: scrolled, take } = useFollowedScroll(scrollRef, -barHeight);
  // Decided once, when the item comes: a fiche already read, even in part, or already opened since the
  // app started, plays no entrance. An answer that is being read again was shown a moment ago.
  const client = useQueryClient();
  const [plays, setPlays] = useState<boolean | null>(null);
  if (plays === null && item !== null) {
    setPlays(fiche.settled && !hasPlaceRead(item) && !wasOpened(client, id, analyzedAt));
  }
  const known = item !== null;
  useEffect(() => {
    if (known) {
      markOpened(client, id, analyzedAt);
    }
  }, [client, known, id, analyzedAt]);
  const reveals = useReveals(scrolled);
  const position = useReadingPosition(id, reading, gate === 'content' && fiche.settled, scrollRef, {
    coveredBottom: covered,
    beforeScroll: reveals.settle,
  });
  const actions = useFicheActions(id, position.stop);
  const anchors = useAnchors();
  /** What a touch lifted, drawn by the layer over the fiche: its title or a passage (RG-163, RG-164). */
  const measurePassage = useCallback(
    (key: string) => frameIn(scrollRef.current, anchors.titleOf(key)),
    [anchors],
  );
  const lift = useLift(measurePassage);
  const { lifted } = lift;
  /** What the layer writes over: words typed are not lost with a copy that does not answer for a moment. */
  const [held, setHeld] = useState(item);
  if (item !== null && item !== held) {
    setHeld(item);
  }
  const barGone = barIsAway(lifted);
  const { place: mascot, behind, jump } = usePeek(position, lifted?.wrote === true);
  /** Not a state: the mascot alone is drawn again for it. */
  const [ink] = useState(() => createLive<InkPlace | null>(null));
  const finish = useFinished(id, position, jump);
  const writes = useItemWrites();
  const titleChange = useTitleChange(item, writes, lift);
  const passages = usePassageChange(item, writes, lift, measurePassage);
  useFocusBack(lift, anchors, passages.inFiche);
  const router = useRouter();
  const titleBottom = useRef<number | null>(null);
  const [titlePassed] = useState(() => createLive(false));

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    position.onScroll(event);
    const { contentOffset } = event.nativeEvent;
    const bottom = titleBottom.current;
    titlePassed.set(bottom !== null && contentOffset.y + barHeight > bottom);
    track();
  };
  /** Where a finger lets the fiche go, then where it stops: once each a gesture, not at each frame. */
  const onStopped = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
    reveals.stopped(nativeEvent.contentOffset.y + barHeight);
  const onHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    titleBottom.current = y + height;
  }, []);

  /** A sheet of the fiche itself: going there is not leaving the fiche. Two presses open one. */
  const { openSheet: keepReading } = position;
  const openSheet = useCallback(
    (href: Href) => {
      keepReading();
      router.navigate(href);
    },
    [keepReading, router],
  );

  const { here, open, track, serve, forget } = useContents(
    id,
    { contents, on: analyzedAt },
    position,
    anchors,
    openSheet,
  );
  const colour = categoryColour(entry?.category?.color, theme.scheme, theme.colors.accent);
  const buttonSize = useBarControlSize();
  const readingBar =
    contents === null || count === null ? null : (
      <ReadingBar
        contents={contents}
        here={here}
        percent={position.percent}
        colour={colour}
        compact={hasBar || !barFixed}
        onPress={open}
      />
    );
  // What floats is drawn after the whole fiche: VoiceOver finds it at its title too.
  const titleActions: SpokenAction[] = [
    ...(position.offer === null
      ? []
      : [{ key: 'resume', title: resumeLabel(position.offer), onPress: position.acceptOffer }]),
    ...(count === null ? [] : [{ key: 'contents', title: contentsTexts.title, onPress: open }]),
    ...(finishes ? [{ key: 'finish', title: endTexts.read, onPress: finish }] : []),
    { key: 'title', title: menuTexts.title, onPress: () => lift.write(TOP) },
  ];
  // A corner, not a band: its height is left free under the content, and still counts as seen.
  const inCorner = barFixed ? null : readingBar;
  const { onTemplateLayout: measureTemplate, frame } = position;
  const { measure, settle } = reveals;
  const { page, measure: measureStrokes } = useFicheStrokes(scrolled, frame, {
    barHeight,
    covered,
  });
  /**
   * What shows of the fiche, for its parts to know which are below it: they are counted from the top of
   * the content, those under the template too (living-fiche design D4).
   */
  const measureArea = useCallback(() => {
    const { height, insetBottom } = frame();
    // Without waiting for a template: an item without a fiche has titles too, and their strokes.
    if (height !== null) {
      const under = insetBottom + covered;
      measure({ top: 0, height: height - barHeight - under, under });
    }
    measureStrokes();
  }, [frame, measure, measureStrokes, barHeight, covered]);
  // The bars are told after the fiche is laid out.
  useEffect(measureArea, [measureArea]);
  const onTemplateLayout = useCallback(
    (event: LayoutChangeEvent) => {
      measureTemplate(event);
      measureArea();
      serve();
    },
    [measureTemplate, measureArea, serve],
  );
  // Another fiche under the reader's eyes (RG-62), or the first one: it is simply there.
  useEffect(() => (known ? settle : undefined), [known, analyzedAt, settle]);

  const bottomBar =
    Bar === undefined || item === null ? null : (
      <Bar
        itemId={id}
        fixed={barFixed}
        aside={barFixed ? readingBar : null}
        gone={barGone}
        onCorrect={() => openSheet(correctHref(id))}
        onHeight={setBottomBarHeight}
        onInk={ink.set}
      />
    );

  const pinned = item?.is_pinned === true;
  const read = item !== null && isRead(item);
  const { stop } = position;
  /** Those of « Et maintenant ? », the same as in the menu; the same object until what they do changes. */
  const endActions = useMemo<EndActions>(
    () => ({
      pin: () => void writes.setPinned(id, !pinned).catch(ignore),
      annotate: () => openSheet(annotationsHref(id)),
      read: () => {
        if (read) {
          // A forced Non lu: nothing is recorded until the fiche is opened again (RG-76).
          stop();
        }
        void writes.forceReadStatus(id, read ? 'to_read' : 'read').catch(ignore);
      },
      finish,
    }),
    [finish, id, openSheet, pinned, read, stop, writes],
  );

  let menu: FicheMenuProps | null = null;
  if (item !== null) {
    const { pin, annotate, read: changeRead } = endActions;
    const handlers: Record<FicheActionKey, () => void> = {
      pin,
      annotate,
      note: () => openSheet(noteHref(id)),
      read: changeRead,
      // The position is still recorded while the fiche is open: a read item stays read (RG-75).
      stopResuming: () => void writes.forceReadStatus(id, 'read').catch(ignore),
      title: () => lift.write(TOP),
      passage: () => passages.raiseFirst({ top: barHeight, covered }),
      correct: () => openSheet(correctHref(id)),
      retry: actions.retry,
      analyze: () => actions.analyze(passages.count.down),
      delete: actions.delete,
    };
    menu = {
      pin: { title: pinned ? menuTexts.unpin : menuTexts.pin, pinned, onPress: handlers.pin },
      actions: ficheActions({
        item,
        offline: fiche.offline,
        passages: passages.count.all > 0,
      }).map((action) => ({
        ...action,
        onPress: action.disabled ? ignore : handlers[action.key],
      })),
    };
  }

  return (
    <>
      <BarTitle title={item?.title ?? ''} passed={titlePassed} />
      {/* While one writes, nothing else is done to the fiche. */}
      {menu === null || barGone ? null : <FicheMenu pin={menu.pin} actions={menu.actions} />}
      <Animated.ScrollView
        ref={followedRef}
        testID="fiche-scroll"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        // « Reprendre » may stop above the zero offset, under the header: React Native would stop it
        // at zero, further in the fiche.
        scrollToOverflowEnabled
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          take();
          reveals.touch();
          forget();
          position.onScrollBeginDrag();
          track();
        }}
        onScrollEndDrag={onStopped}
        onMomentumScrollEnd={(event) => {
          onStopped(event);
          position.onMomentumScrollEnd();
          track();
        }}
        onLayout={(event) => {
          position.onLayout(event);
          measureArea();
        }}
        onContentSizeChange={(width, height) => {
          position.onContentSizeChange(width, height);
          measureStrokes();
        }}
        contentContainerStyle={[
          styles.content,
          {
            gap: theme.spacing.lg,
            paddingHorizontal: theme.spacing.lg,
            paddingTop: theme.spacing.lg,
            paddingBottom:
              theme.spacing.xxl + covered + (inCorner === null ? 0 : buttonSize + theme.spacing.sm),
          },
        ]}
      >
        {gate !== 'content' ? (
          <CopyGate gate={gate} />
        ) : entry !== null ? (
          <AnchorsContext.Provider value={anchors}>
            <TitleChangeContext.Provider value={titleChange.title}>
              <TitleActionsContext.Provider value={titleActions}>
                {/* In a fiche already read, nothing enters: the scroll draws its strokes alone. */}
                <RevealScope value={reveals} enters={plays === true}>
                  <StrokeScope page={page}>
                    <InkScope position={plays === true ? scrolled : null}>
                      {/* From the review, the zoom of iOS brings the first screen. */}
                      <EntranceScope
                        plays={plays === true && Bar === undefined}
                        entrance="firstReading"
                      >
                        <PassagesContext.Provider value={passages.inFiche}>
                          <FicheContent
                            entry={entry}
                            image={image}
                            cover={cover}
                            scrolled={scrolled}
                            coverStretches={Bar === undefined && !zoomed}
                            offline={fiche.offline}
                            actions={actions}
                            endActions={finishes ? endActions : null}
                            onOpenSheet={openSheet}
                            percent={position.percent}
                            onHeaderLayout={onHeaderLayout}
                            onTemplateLayout={onTemplateLayout}
                          />
                        </PassagesContext.Provider>
                      </EntranceScope>
                    </InkScope>
                  </StrokeScope>
                </RevealScope>
              </TitleActionsContext.Provider>
            </TitleChangeContext.Provider>
          </AnchorsContext.Provider>
        ) : fiche.settled ? (
          // The message has its own sides: with those of the page too, « bibliothèque. » would be cut at
          // the largest text size.
          <View testID="fiche-gone" style={{ marginHorizontal: -theme.spacing.lg }}>
            <StateMessage icon={stateIcons.gone} title={GONE} />
          </View>
        ) : null}
        {barFixed ? null : bottomBar}
      </Animated.ScrollView>
      {/* After the scroll view, which the native screen looks for first. */}
      {floats ? <PageFade height={covered} gone={barGone} /> : null}
      {/* Before the bars, that it comes up from behind. */}
      <FichePeek place={mascot} behind={behind} over={covered} ink={ink} gone={barGone} />
      {count === null ? (
        <ReadingProgress
          percent={position.percent}
          shown={reading !== null}
          colour={colour}
          top={barHeight}
        />
      ) : null}
      <FicheFooter
        over={covered}
        offer={
          position.offer === null
            ? null
            : {
                percent: position.offer,
                onResume: position.acceptOffer,
                onDismiss: position.dismissOffer,
              }
        }
        button={inCorner}
      />
      {!barFixed ? null : hasBar ? (
        bottomBar
      ) : readingBar === null && !finishes ? null : (
        <FloatingBar
          testID={readingBar === null ? 'fiche-finish-bar' : 'fiche-reading-bar'}
          gone={barGone}
          onHeight={setBottomBarHeight}
        >
          {readingBar}
          {finishes ? (
            <FinishButton atEnd={position.atEnd} behind={behind} onInk={ink.set} onPress={finish} />
          ) : null}
        </FloatingBar>
      )}
      {/* Over all of it: what it lifts is drawn in its place, and the rest fades. */}
      {[lifted, lifted?.before ?? null].map((each) =>
        held === null || each === null ? null : (
          <FicheLayer
            key={each.run}
            lift={lift}
            lifted={each}
            item={held}
            change={titleChange}
            passages={passages}
            top={barHeight}
            mascotWaits={behind}
          />
        ),
      )}
      {/* A finger that goes down over the layer closes nothing. */}
      {zoomed ? <ClosesFromEdge asked={lifted !== null} /> : null}
      {/* Under one from the review, the tabs are away too. */}
      {zoomed && Bar === undefined ? <ClosingWatch onChange={setClosing} /> : null}
    </>
  );
}

/** A write of the fiche rejects only when the copy is unavailable: the screen already says so. */
const ignore = () => undefined;

function hasFiche(item: FicheEntry['item']): boolean {
  return item.fiche !== undefined && item.fiche !== null;
}

/**
 * Whether a part of the item was read: it opens on a fiche the user knows. Not `isRead`: one opened and
 * left at its very top still arrives once the app was started again.
 */
function hasPlaceRead({ read_status, read_progress }: FicheEntry['item']): boolean {
  return read_status === 'read' || read_progress >= PLACE_THRESHOLD;
}

/** Its image and its cover are not the item's at any time: `useSteadyCover`. */
type ContentProps = FicheTop & {
  entry: FicheEntry;
  /** How far the fiche is from its top. */
  scrolled: ScrollDistance;
  /** Not in a fiche that grew from a card: pulling it down closes it. */
  coverStretches: boolean;
  offline: boolean;
  actions: FicheActions;
  /** What « Et maintenant ? » does; null in a fiche opened from a card of the review. */
  endActions: EndActions | null;
  onOpenSheet: (href: Href) => void;
  percent: Live<number>;
  onHeaderLayout: (event: LayoutChangeEvent) => void;
  onTemplateLayout: (event: LayoutChangeEvent) => void;
};

/**
 * What the fiche shows of a known item; a fragment: each part is a child of the scroll view, so
 * that the template's layout gives its bottom in the content (design D12). Memoised: neither a scroll
 * nor what is laid over the fiche draws it again.
 */
const FicheContent = memo(function FicheContent({
  entry,
  image,
  cover,
  scrolled,
  coverStretches,
  offline,
  actions,
  endActions,
  onOpenSheet,
  percent,
  onHeaderLayout,
  onTemplateLayout,
}: ContentProps) {
  const theme = useTheme();
  const { item } = entry;
  const analysis = analysisStateOf(item, { offline });
  const withFiche = hasFiche(item);
  const analyzing = actions.pending === 'analyze';
  // Absent from an item an older server answered, its screen from one synced before the screens.
  const reelSources = reelSourcesOf(item);
  const machineTexts = machineTextsOf(reelSources);
  const opensOriginal = item.url !== null && isOpenable(item.url);
  const notices = noticesOf(item);
  const gap = theme.spacing.lg;
  /** What stands around a fiche folds as long as it is this one: another brings its own, simply there (RG-62). */
  const on = item.analyzed_at;
  return (
    <>
      {image !== null ? (
        <ItemImage asset={image} label={item.title} />
      ) : item.kind === 'image' ? null : (
        <FicheCover
          id={item.id}
          cover={cover}
          kind={item.kind}
          colour={entry.category?.color}
          position={scrolled}
          bleed={theme.spacing.lg}
          stretches={coverStretches}
        />
      )}
      <FicheHeader
        entry={entry}
        showPending={offline && entry.pendingCount > 0}
        percent={withFiche && item.read_status === 'in_progress' ? percent : null}
        onOpenSheet={onOpenSheet}
        onLayout={onHeaderLayout}
      />
      <OriginLine item={item} />
      <Fold key={`added ${on}`} open={withFiche && isShown(item.note_added)} gap={gap}>
        <NoteAdded text={item.note_added} />
      </Fold>
      <Fold open={actions.pending !== null} gap={gap}>
        <WritePending
          pending={actions.pending !== null}
          text={analyzing ? actionTexts.analyzing : undefined}
          hint={analyzing ? waitingHint(item) : null}
        />
      </Fold>
      <Fold key={`notices ${on}`} open={notices.length > 0} gap={gap}>
        <FicheNotices notices={notices} />
      </Fold>
      <Fold key={`state ${on}`} open={analysis !== null} gap={gap}>
        {analysis === null ? null : (
          <AnalysisState
            state={analysis}
            onAction={(key) => {
              if (key === 'retry') {
                actions.retry();
              } else if (withFiche) {
                actions.analyze(countPassages(shownFiche(item)).down);
              } else {
                actions.analyzeFirst();
              }
            }}
          />
        )}
      </Fold>
      {withFiche ? (
        <FicheTemplate
          shown={shownFiche(item)}
          itemId={item.id}
          onOpenSheet={onOpenSheet}
          onLayout={onTemplateLayout}
        />
      ) : null}
      {/* Not in the template: its layout gives the end of the reading (RG-75, RG-76). */}
      {withFiche ? <NoteLeftOut item={item} /> : null}
      <Fold key={`read ${on}`} open={item.read_status === 'read'} gap={gap}>
        <ReadMark />
      </Fold>
      <RequestBlocks entry={entry} offline={offline} />
      <WebSupplement entry={entry} offline={offline} />
      <RelatedFiches entry={entry} offline={offline} />
      <Reveal testID="fiche-noted">
        <SectionTitle id={NOTED_TITLE} title={NOTED_BY_YOU} />
      </Reveal>
      <Annotations
        annotations={item.annotations}
        onEdit={() => onOpenSheet(annotationsHref(item.id))}
      />
      <ItemText item={item} onEdit={() => onOpenSheet(noteHref(item.id))} />
      <WordsLeft shown={shownFiche(item)} />
      {opensOriginal || machineTexts !== null ? (
        <Reveal testID="fiche-original">
          <SectionTitle title={originalTexts.heading} />
        </Reveal>
      ) : null}
      {item.url !== null && opensOriginal ? <OpenOriginal url={item.url} /> : null}
      {machineTexts === null ? null : (
        <Button
          label={machineTexts.open}
          kind="secondary"
          onPress={() => onOpenSheet(transcriptHref(item.id))}
        />
      )}
      {withFiche && endActions !== null ? <NextBlock item={item} actions={endActions} /> : null}
      <QuietLine text={withFiche && reelSources !== null ? sourcesText(reelSources) : null} />
      {/* Absent from an older server's item, as the sources. */}
      <AnalysisCost microUsd={item.analysis_cost_micro_usd ?? null} />
    </>
  );
});

/**
 * « Lu ✓ » below the template once its end was reached, or the user forced « Lu » (E4, RG-75): not as
 * soon as the item is read (`isRead`), which it is once opened.
 */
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
});
