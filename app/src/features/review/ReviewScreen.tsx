import { Stack } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { AccessibilityInfo, ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { onMerged } from '@/features/classification/mergeEvents';
import { WritePending } from '@/features/classification/WritePending';
import type { ReviewEntry } from '@/features/offline/queries';
import { Button } from '@/ui/Button';
import { HeaderButton } from '@/ui/HeaderButton';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { ProposalCard, type ShownProposal } from './ProposalCard';
import { ReviewItemRow } from './ReviewItemRow';
import {
  categoryLine,
  DONE_HELP,
  NOTHING_SINCE_LAST,
  NOTHING_YET,
  readStateOf,
  reviewSubtitle,
  typeLine,
} from './texts';
import {
  proposalKey,
  treatedAnnouncement,
  withTreatment,
  type ProposalRef,
  type Treatment,
} from './treated';
import { useCompleteReview } from './useCompleteReview';
import { useProposalGestures } from './useProposalGestures';
import { useReview, type Review } from './useReview';
import { useReviewEntries } from './useReviewEntries';

type ItemSummary = components['schemas']['ItemSummary'];

const NO_ITEM: ItemSummary[] = [];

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
  };
}

/**
 * The review (RG-70 to RG-73, review design D6): read from the server once per opening, the
 * proposals first with one gesture per button, then the items filed since the last review, their
 * names from the copy. Online only: without the server it says so.
 */
export function ReviewScreen() {
  const theme = useTheme();
  const now = useNow();
  const { read, readAt, retry } = useReview();
  const review = read?.kind === 'done' ? read.review : undefined;
  const items = review?.items ?? NO_ITEM;
  const copy = useReviewEntries(items, readAt);
  const names = copy.answered ? copy.value : undefined;
  const proposals = useMemo(
    () => (review === undefined ? [] : proposalsOf(review, names?.categoryPaths ?? {})),
    [review, names],
  );

  // What was done to each proposal, until the screen is left (Q5-A, review design D10). The card
  // changes and its focused button goes: VoiceOver is told what was done.
  const [treated, setTreated] = useState<ReadonlyMap<string, Treatment>>(() => new Map());
  const treat = useCallback((ref: ProposalRef, treatment: Treatment) => {
    setTreated((before) => withTreatment(before, proposalKey(ref), treatment));
    AccessibilityInfo.announceForAccessibility(treatedAnnouncement(ref, treatment));
  }, []);
  const gestures = useProposalGestures(treat);
  const completion = useCompleteReview();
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

  const entries =
    names?.entries ?? (copy.unavailable ? items.map(bareEntry) : items.length === 0 ? [] : null);
  const subtitle =
    review === undefined ? null : reviewSubtitle(items.length, review.last_review_at, now);
  const offered = review !== undefined;
  const finish = () => {
    if (review !== undefined) {
      void completion.complete(review.reviewed_until);
    }
  };

  const header = (
    <View style={{ gap: theme.spacing.md }}>
      {subtitle === null ? null : (
        <ThemedText size="callout" color="textMuted">
          {subtitle}
        </ThemedText>
      )}
      <WritePending pending={pending} />
      {proposals.length === 0 ? null : (
        <>
          <ThemedText size="subheading" weight="bold" accessibilityRole="header">
            Propositions
          </ThemedText>
          {proposals.map((proposal) => (
            <ProposalCard
              key={proposalKey(proposal.ref)}
              proposal={proposal}
              treatment={treated.get(proposalKey(proposal.ref))}
              disabled={pending}
              onAccept={() => void gestures.accept(proposal.ref)}
              onRename={() => void gestures.rename(proposal.ref)}
              onMerge={() => gestures.merge(proposal.ref)}
            />
          ))}
        </>
      )}
      {items.length === 0 ? null : (
        <ThemedText size="subheading" weight="bold" accessibilityRole="header">
          Rangés cette nuit
        </ThemedText>
      )}
    </View>
  );

  let empty: ReactElement;
  const state = read === undefined ? null : readStateOf(read);
  if (read === undefined || (review !== undefined && entries === null)) {
    empty = (
      <View style={[styles.loading, { padding: theme.spacing.xxl }]}>
        <ActivityIndicator
          accessibilityLabel="Chargement de la revue…"
          color={theme.colors.textMuted}
        />
      </View>
    );
  } else if (state !== null) {
    empty = (
      <StateMessage icon={state.icon} title={state.title} text={state.text}>
        {state.retry ? <Button label="Réessayer" onPress={retry} /> : null}
      </StateMessage>
    );
  } else if (proposals.length === 0) {
    empty = (
      <StateMessage
        icon="checkmark"
        title="Rien de neuf"
        text={review?.last_review_at === null ? NOTHING_YET : NOTHING_SINCE_LAST}
      />
    );
  } else {
    empty = (
      <ThemedText color="textMuted">
        {review?.last_review_at === null ? NOTHING_YET : NOTHING_SINCE_LAST}
      </ThemedText>
    );
  }

  const footer =
    review === undefined || (items.length === 0 && proposals.length === 0) ? null : (
      <View style={{ gap: theme.spacing.sm, paddingTop: theme.spacing.lg }}>
        <ThemedText size="caption" color="textMuted">
          {DONE_HELP}
        </ThemedText>
        <Button label="Terminer la revue" disabled={pending} onPress={finish} />
      </View>
    );

  return (
    <>
      <Stack.Screen
        options={{
          // Instead of the stack's native items, which a `headerRight` does not replace.
          unstable_headerRightItems: undefined,
          headerRight: offered
            ? () => <HeaderButton label="Terminer" bold disabled={pending} onPress={finish} />
            : () => null,
        }}
      />
      <FlatList
        testID="review-screen"
        style={{ backgroundColor: theme.colors.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { padding: theme.spacing.lg }]}
        data={entries ?? []}
        keyExtractor={(entry) => entry.summary.id}
        renderItem={({ item }) => <ReviewItemRow entry={item} />}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ paddingBottom: theme.spacing.md }}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
      />
    </>
  );
}

/** The room between two items. */
function Separator() {
  const theme = useTheme();
  return <View style={{ height: theme.spacing.sm }} />;
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  loading: {
    alignItems: 'center',
  },
});
