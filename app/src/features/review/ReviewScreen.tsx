import { Stack, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';

import type { components } from '@/api/schema.gen';
import { correctHref } from '@/features/classification';
import { onMerged } from '@/features/classification/mergeEvents';
import { useCloseSheet, useIsShown } from '@/features/classification/useCloseSheet';
import { WritePending } from '@/features/classification/WritePending';
import { ScreenStatusBar } from '@/features/navigation/ScreenStatusBar';
import { useSeen } from '@/features/navigation/useSeen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';
import { usePassedCards } from '@/features/offline/usePassedCards';
import { ON_WATER } from '@/features/today/scene/moments';
import { Button } from '@/ui/Button';
import { HeaderButton } from '@/ui/HeaderButton';
import { useBarTitles } from '@/ui/largeTitle';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { useWithoutTabs } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import type { Ending } from './end/useCelebration';
import { dropCompletionName } from './hundred/completionName';
import { HeldInk } from './hundred/HeldInk';
import { HundredMoment } from './hundred/HundredMoment';
import { useMoment } from './hundred/useMoment';
import { useUnderSea } from './opening/useUnderSea';
import { ProposalCard, type ShownProposal } from './ProposalCard';
import { ReviewDeck, type BehindBar, type CardExtras } from './ReviewDeck';
import { ReviewList } from './ReviewList';
import {
  categoryLine,
  NOTHING_SINCE_LAST,
  NOTHING_YET,
  readStateOf,
  REVIEW_TITLE,
  reviewSubtitle,
  typeLine,
} from './texts';
import { itemCardKey } from './deck';
import {
  proposalKey,
  treatedAnnouncement,
  withTreatment,
  type ProposalRef,
  type Treatment,
} from './treated';
import { useCompleteReview } from './useCompleteReview';
import { useDeck } from './useDeck';
import { useDeckMessages } from './useDeckMessages';
import { useProposalGestures } from './useProposalGestures';
import { useReview, type Review } from './useReview';
import { useReviewEntries } from './useReviewEntries';

type ItemSummary = components['schemas']['ItemSummary'];

const NO_ITEM: ItemSummary[] = [];
const NO_ROOT: CategoryNode[] = [];
const NONE_LEFT: ReadonlySet<string> = new Set();

/** The proposals of a review, categories then types in the order answered (review design D6). */
function proposalsOf(review: Review, paths: Record<number, string>): ShownProposal[] {
  const answered = new Map(review.proposed_categories.map((c) => [c.id, c.name]));
  return [
    ...review.proposed_categories.map((category) => {
      const parent = category.parent_id;
      const above = parent === null ? null : (paths[parent] ?? answered.get(parent) ?? null);
      return {
        ref: { kind: 'category' as const, id: category.id, name: category.name },
        count: category.item_count,
        line: categoryLine(category.item_count, above),
        reason: category.proposal_reason,
      };
    }),
    ...review.proposed_content_types.map((type) => ({
      ref: { kind: 'type' as const, key: type.key, name: type.name },
      count: type.item_count,
      line: typeLine(type.item_count),
      reason: type.proposal_reason,
    })),
  ];
}

/** An item the copy cannot name (the copy unavailable): shown as the review answered it. */
function bareEntry(summary: ItemSummary): ReviewEntry {
  return {
    summary,
    category: null,
    otherCategories: [],
    contentTypeName: null,
    tags: [],
    categoryProposed: false,
    typeProposed: false,
    copied: null,
  };
}

/** The items as the copy names them, in the order answered; null until it has answered. */
function useEntries(items: ItemSummary[], readAt: number) {
  const copy = useReviewEntries(items, readAt);
  const names = copy.answered ? copy.value : undefined;
  const { settled, unavailable } = copy;
  const entries = useMemo(
    () => names?.entries ?? (unavailable ? items.map(bareEntry) : items.length === 0 ? [] : null),
    [items, names, unavailable],
  );
  const byId = useMemo(
    () => (entries === null ? null : new Map(entries.map((entry) => [entry.summary.id, entry]))),
    [entries],
  );
  return {
    entries,
    byId,
    /** They are what the copy holds now, or it cannot be read. */
    isRead: settled || unavailable,
    categoryPaths: names?.categoryPaths,
    roots: names?.roots,
  };
}

/**
 * The review (RG-70 to RG-73, RG-148, review-deck design D1): read from the server once per opening,
 * then shown card by card or as a list, both sharing what is done here: the cards passed, the
 * proposals treated, « Terminer ». Online only: without the server it says so.
 */
export function ReviewScreen() {
  // One sorts here, whatever it then shows.
  useWithoutTabs(useSeen());
  const theme = useTheme();
  const router = useRouter();
  const now = useNow();
  const { read, kept, readAt, retry } = useReview();
  const review = read?.kind === 'done' ? read.review : undefined;
  const items = review?.items ?? NO_ITEM;
  const { entries, byId, isRead, categoryPaths, roots = NO_ROOT } = useEntries(items, readAt);
  const state = read === undefined ? null : readStateOf(read);
  // Never kept: the review always opens on its cards.
  const [listShown, setListShown] = useState(false);
  const deck = useDeck(review, kept, byId, { isRead, onCards: !listShown });
  const left = deck?.left ?? NONE_LEFT;
  /** The items that have not left the review since it was read: deleted, or to be analysed again. */
  const here = useMemo(
    () => (entries ?? []).filter(({ summary }) => !left.has(itemCardKey(summary.id))),
    [entries, left],
  );
  const waits = state === null && (entries === null || byId === null || deck === null);
  /** None as it opens under the sea, then that of iOS: it is asked again to close. */
  const animation = useUnderSea(!waits);
  // Whatever is shown since: the last page enters once a review.
  const [ending, setEnding] = useState<Ending>('new');
  /** The night of the last page is behind the native bar. */
  const [night, setNight] = useState<BehindBar | null>(null);
  const { headerTitleStyle } = useBarTitles();
  const proposals = useMemo(
    () => (review === undefined ? [] : proposalsOf(review, categoryPaths ?? {})),
    [review, categoryPaths],
  );
  const proposalsByKey = useMemo(
    () => new Map(proposals.map((proposal) => [proposalKey(proposal.ref), proposal])),
    [proposals],
  );

  // What was done to each proposal, until the screen is left (Q5-A, review design D10). The card
  // changes and its focused button goes: VoiceOver is told what was done.
  const [treated, setTreated] = useState<ReadonlyMap<string, Treatment>>(() => new Map());
  const treat = useCallback((ref: ProposalRef, treatment: Treatment) => {
    setTreated((before) => withTreatment(before, proposalKey(ref), treatment));
    AccessibilityInfo.announceForAccessibility(treatedAnnouncement(ref, treatment));
  }, []);
  const gestures = useProposalGestures(treat);
  /** The proposal whose name is being changed on its card: it leaves with it. */
  const [renamed, setRenamed] = useState<string | null>(null);
  const large = useAccessibilityTextSize();
  const nameBlock = useRef<ViewInstance>(null);
  const completion = useCompleteReview();
  const { forget } = usePassedCards();
  const pending = gestures.pending || completion.pending;

  // The merge sheet tells its merges; only those of a proposal of this review are treated here.
  useEffect(
    () =>
      onMerged((event) => {
        const merged = proposals.find(
          ({ ref }) =>
            ref.kind === event.kind &&
            (ref.kind === 'category' ? String(ref.id) : ref.key) === event.id,
        );
        if (merged !== undefined) {
          treat(merged.ref, { kind: 'merged', target: event.targetName });
        }
      }),
    [proposals, treat],
  );

  const isShown = useIsShown();
  const close = useCloseSheet();
  /** Read as it is pressed, before the drawing that turns « Terminer » off. */
  const celebrates = useRef(false);
  const { moment, covered, clockOnInk, start, touch, stay } = useMoment((uncover) => {
    if (!isShown()) {
      // Another screen came over it: it is found again as it was, and can be completed again.
      celebrates.current = false;
      uncover();
      return;
    }
    close();
  });
  const celebrated = moment !== null || covered;
  const finish = async () => {
    if (review === undefined || celebrates.current) {
      return;
    }
    const completed = await completion.complete(review.reviewed_until);
    if (completed === null) {
      return;
    }
    forget();
    if (completed.hundred === null || !isShown()) {
      // Left meanwhile, the hundred keeps its name: the next completion is answered it (RG-153).
      close();
      return;
    }
    dropCompletionName();
    celebrates.current = true;
    start(completed.hundred);
  };

  const back = () => {
    setRenamed(null);
    deck?.back();
  };
  useDeckMessages({
    last: deck?.last ?? null,
    ended: deck?.front === deck?.cards.length,
    onCards: !listShown,
    onBack: back,
  });

  const nothing = review?.last_review_at === null ? NOTHING_YET : NOTHING_SINCE_LAST;
  const shared = {
    subtitle: review === undefined ? null : reviewSubtitle(here.length, review.last_review_at, now),
    nothing: items.length === 0 ? nothing : null,
    pending,
    finished: celebrated,
    renderProposal: (proposal: ShownProposal, onCard: CardExtras = {}) => (
      <ProposalCard
        proposal={proposal}
        treatment={treated.get(proposalKey(proposal.ref))}
        disabled={pending}
        onAccept={() => void gestures.accept(proposal.ref)}
        onRename={() =>
          // In the list as at the accessibility sizes, a field would be under the keyboard.
          onCard.place === undefined || large
            ? void gestures.rename(proposal.ref)
            : setRenamed(proposalKey(proposal.ref))
        }
        naming={
          !large && onCard.inFront === true && renamed === proposalKey(proposal.ref)
            ? {
                onAccept: (typed) => gestures.acceptAs(proposal.ref, typed),
                onCancel: () => setRenamed(null),
                block: nameBlock,
              }
            : null
        }
        onMerge={() => gestures.merge(proposal.ref)}
        {...onCard}
      />
    ),
    onFinish: () => void finish(),
  };

  let content: ReactElement;
  if (state !== null) {
    content = (
      <Message>
        <StateMessage icon={state.icon} title={state.title} text={state.text}>
          <Button label="Réessayer" onPress={retry} />
        </StateMessage>
      </Message>
    );
  } else if (entries === null || byId === null || deck === null) {
    content = (
      <Message>
        <View style={[styles.loading, { padding: theme.spacing.xxl }]}>
          <ActivityIndicator
            accessibilityLabel="Chargement de la revue…"
            color={theme.colors.textMuted}
          />
        </View>
      </Message>
    );
  } else if (items.length === 0 && proposals.length === 0) {
    content = (
      <Message>
        <WritePending pending={pending} />
        <StateMessage mascot="asleep" title="Rien de neuf" text={nothing} />
      </Message>
    );
  } else if (listShown) {
    content = (
      <ReviewList
        {...shared}
        proposals={proposals}
        entries={here}
        onShowCards={() => setListShown(false)}
      />
    );
  } else {
    content = (
      <ReviewDeck
        {...shared}
        cards={deck.cards}
        front={deck.front}
        count={deck.count}
        turns={deck.turns}
        canGoBack={deck.canGoBack}
        waiting={deck.aside}
        marked={deck.marked}
        last={deck.last}
        ending={ending}
        onEnding={setEnding}
        entries={byId}
        roots={roots}
        proposals={proposalsByKey}
        isTreated={(key) => treated.has(key)}
        untreated={proposals.filter(({ ref }) => !treated.has(proposalKey(ref))).length}
        onPass={(key) => {
          setRenamed(null);
          deck.pass(key);
        }}
        onLater={(key) => {
          setRenamed(null);
          deck.later(key);
        }}
        onBack={back}
        onKeep={close}
        typing={!large && renamed !== null && !treated.has(renamed)}
        typed={nameBlock}
        onTouch={deck.touched}
        onCorrect={(id) => {
          deck.correcting(id);
          router.navigate(correctHref(id));
        }}
        onShowList={() => {
          setRenamed(null);
          setListShown(true);
        }}
        onNight={setNight}
        covered={covered}
      />
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          animation,
          // Said by the screen, which stays, and each time whole: what a screen was given is kept once
          // the one that gave it is gone (living-review design D9). Nothing of it is left on the ink, with
          // which the screen goes back (hundredth-item design D6).
          title: covered ? '' : REVIEW_TITLE,
          headerBackVisible: covered ? false : undefined,
          // Without glass, the bar is opaque.
          headerTransparent: covered ? true : undefined,
          headerTitleStyle:
            night !== null ? { ...headerTitleStyle, color: ON_WATER } : headerTitleStyle,
          headerTintColor: night !== null ? ON_WATER : undefined,
          headerUserInterfaceStyle: night !== null ? 'dark' : undefined,
          // Hidden, the lines of the top would be read through the title as they scroll under it.
          scrollEdgeEffects: { top: night === 'whole' || covered ? 'hidden' : 'automatic' },
          // Instead of the stack's native items, which a `headerRight` does not replace.
          unstable_headerRightItems: undefined,
          headerRight:
            review === undefined || covered
              ? () => null
              : () => (
                  <HeaderButton
                    label="Terminer"
                    bold
                    disabled={pending || celebrated}
                    onPress={() => void finish()}
                    ground={night !== null ? 'dark' : undefined}
                  />
                ),
        }}
      />
      {night !== null || clockOnInk ? <ScreenStatusBar ground="dark" /> : null}
      {content}
      {covered ? <HeldInk /> : null}
      {moment === null ? null : <HundredMoment {...moment} onTouch={touch} onTall={stay} />}
    </>
  );
}

/** The screen while there is neither card nor list. */
function Message({ children }: { children: ReactNode }) {
  return <Screen testID="review-screen">{children}</Screen>;
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
  },
});
