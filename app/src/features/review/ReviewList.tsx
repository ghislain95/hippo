import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { WritePending } from '@/features/classification/WritePending';
import type { ReviewEntry } from '@/features/offline/queries';
import { Button } from '@/ui/Button';
import { Fold } from '@/ui/motion/Fold';
import { useFoldedRows, type FoldedRow } from '@/ui/motion/foldedRows';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';

import type { ShownProposal } from './ProposalCard';
import { ReviewItemRow } from './ReviewItemRow';
import { deckTexts, DONE_HELP } from './texts';
import { TextAction } from './TextAction';
import { proposalKey } from './treated';

type Props = {
  subtitle: string | null;
  /** In place of the items, when the review has none. */
  nothing: string | null;
  proposals: readonly ShownProposal[];
  /** The card of a proposal with its gestures, the same as on the cards. */
  renderProposal: (proposal: ShownProposal) => ReactElement;
  /** The items of the review, in the order answered. */
  entries: readonly ReviewEntry[];
  /** A write waits: it is said, and « Terminer la revue » does nothing. */
  pending: boolean;
  /** The review is completed, its hundred being shown: « Terminer la revue » does nothing more. */
  finished: boolean;
  onShowCards: () => void;
  onFinish: () => void;
};

/**
 * The whole review at once (RG-148, review-deck design D1): the proposals with their gestures, then
 * every item in the order answered, each with its context menu, and « Terminer la revue ». An item that
 * leaves the review meanwhile folds in its place.
 */
export function ReviewList({
  subtitle,
  nothing,
  proposals,
  renderProposal,
  entries,
  pending,
  finished,
  onShowCards,
  onFinish,
}: Props) {
  const theme = useTheme();
  const { rows, settled } = useFoldedRows(entries, idOf);
  // The room over an item is its own, the first one too: it goes with it.
  const over = theme.spacing.sm;
  const renderItem = ({ item: { key, item, open, appears } }: { item: FoldedRow<ReviewEntry> }) => (
    <Fold
      testID="review-fold"
      open={open}
      appears={appears}
      onSettled={(isOpen) => settled(key, isOpen)}
    >
      <View style={{ paddingTop: over }}>
        <ReviewItemRow entry={item} />
      </View>
    </Fold>
  );
  const header = (
    <View style={{ gap: theme.spacing.md }}>
      {subtitle === null ? null : (
        <ThemedText size="callout" color="textMuted">
          {subtitle}
        </ThemedText>
      )}
      <Fold open={pending} gap={theme.spacing.md}>
        <WritePending pending={pending} />
      </Fold>
      <View style={styles.end}>
        <TextAction label={deckTexts.cards} icon="rectangle.stack" onPress={onShowCards} />
      </View>
      {proposals.length === 0 ? null : (
        <>
          <Title size="subheading" accessibilityRole="header">
            Propositions
          </Title>
          {proposals.map((proposal) => (
            <View key={proposalKey(proposal.ref)}>{renderProposal(proposal)}</View>
          ))}
        </>
      )}
      <Fold open={entries.length > 0} gap={theme.spacing.md}>
        <Title size="subheading" accessibilityRole="header">
          Rangés cette nuit
        </Title>
      </Fold>
    </View>
  );
  const footer = (
    <View style={{ gap: theme.spacing.sm, paddingTop: theme.spacing.lg }}>
      <ThemedText size="caption" color="textMuted">
        {DONE_HELP}
      </ThemedText>
      <Button label={deckTexts.finish} disabled={pending || finished} onPress={onFinish} />
    </View>
  );
  return (
    <FlatList
      testID="review-screen"
      style={{ backgroundColor: theme.colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { padding: theme.spacing.lg }]}
      data={rows}
      keyExtractor={({ key }) => key}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListHeaderComponentStyle={{ paddingBottom: theme.spacing.md - over }}
      ListEmptyComponent={
        nothing === null ? undefined : (
          <ThemedText color="textMuted" style={{ paddingTop: over }}>
            {nothing}
          </ThemedText>
        )
      }
      ListFooterComponent={footer}
    />
  );
}

const idOf = ({ summary }: ReviewEntry) => summary.id;

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  end: {
    alignItems: 'flex-end',
  },
});
