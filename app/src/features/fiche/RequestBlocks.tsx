import { StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';

import type { FicheEntry } from '@/features/offline/queries';
import { tintedCard } from '@/ui/colour';
import { Inked } from '@/ui/motion/Inked';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { AddedBlock, RemoveFoot } from './AddedBlock';
import { ComparedTables } from './ComparedTables';
import { COMPARISON, SEARCH } from './contents';
import { FoldedPart } from './FoldedPart';
import { FoundSentences } from './FoundSentences';
import {
  standingText,
  type ComparisonAnswer,
  type RequestBlock as Block,
  type RequestKind,
  type SearchAnswer,
  type Standing,
} from './requests';
import { ANSWER_REMOVED, comparisonTexts, plainSpaces, searchTexts } from './texts';
import { useRemovalSaid } from './useRemoval';
import { useAnswerRemoval, useRequestsOf } from './useRequests';

type Props = {
  entry: FicheEntry;
  /** The sync state is « offline »: the answers are read, a site or a fiche opens, « Retirer » waits. */
  offline: boolean;
};

/**
 * « Cherché à ta demande » then « Comparé à ta demande » (RG-145, RG-158, capture-note design D22):
 * what the capture note asked, and its answer or where it stands. Below the template, where they move
 * neither the text nor the reading position.
 */
export function RequestBlocks({ entry, offline }: Props) {
  const { web, compare } = useRequestsOf(entry);
  const { id } = entry.item;
  return (
    <>
      <RequestBlock itemId={id} kind="web" block={web} offline={offline}>
        {web?.answer ? <FoundSentences sentences={web.answer.sentences} /> : null}
      </RequestBlock>
      <RequestBlock itemId={id} kind="compare" block={compare} offline={offline}>
        {compare?.answer ? <ComparedTables tables={compare.answer.tables} /> : null}
      </RequestBlock>
    </>
  );
}

/** Its heading says what it is: its colour only tells the two apart at a glance. */
const LOOKS = {
  web: { id: SEARCH, texts: searchTexts, swatch: 'Vert' },
  compare: { id: COMPARISON, texts: comparisonTexts, swatch: 'Violet' },
} as const;

type BlockProps = {
  itemId: string;
  kind: RequestKind;
  /** Null without a request of this kind: always drawn, it says to VoiceOver that its answer left. */
  block: Block<SearchAnswer | ComparisonAnswer> | null;
  offline: boolean;
  /** What was answered. */
  children: ReactNode;
};

function RequestBlock({ itemId, kind, block, offline, children }: BlockProps) {
  const theme = useTheme();
  const { pending, busy, remove } = useAnswerRemoval();
  const answer = block?.answer ?? null;
  const leaving = useRemovalSaid(answer === null ? 0 : 1, ANSWER_REMOVED);
  const { id, texts, swatch } = LOOKS[kind];
  const standing = block?.standing ?? null;
  const rule = { borderColor: theme.colors.border };
  return (
    <FoldedPart open={block !== null} gap={theme.spacing.lg}>
      <AddedBlock id={id} heading={texts.heading} colours={tintedCard(swatch, theme.scheme)}>
        <FoldedPart open={answer !== null}>
          {answer === null ? null : (
            <>
              <Inked>
                <View style={[styles.above, rule]}>
                  <Asked question={answer.asked} said={answer.origin} />
                </View>
              </Inked>
              {children}
              <RemoveFoot
                label={texts.removeLabel}
                offline={offline}
                busy={busy}
                pending={pending !== null}
                onPress={() => remove({ itemId, kind, answeredAt: answer.answeredAt }, leaving)}
              />
            </>
          )}
        </FoldedPart>
        <FoldedPart open={standing !== null}>
          {standing === null ? null : (
            <Inked>
              <View style={answer === null ? null : [styles.below, rule]}>
                <Waiting standing={standing} />
              </View>
            </Inked>
          )}
        </FoldedPart>
      </AddedBlock>
    </FoldedPart>
  );
}

/** A request without answer, and where it stands: no longer « dans le quart d'heure » after a while. */
function Waiting({ standing }: { standing: Standing }) {
  const now = useNow(standing.state === 'waiting' ? 'minute' : 'day');
  return <Asked question={standing.question} said={standingText(standing, now)} />;
}

/** What the note asked, as the AI worded it, over what is said of it. */
function Asked({ question, said }: { question: string | null; said: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        gap: theme.spacing.xs,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
      }}
    >
      {question === null ? null : (
        <ThemedText selectable weight="semibold" accessibilityLabel={plainSpaces(question)}>
          {question}
        </ThemedText>
      )}
      <ThemedText size="callout" color="textMuted" accessibilityLabel={plainSpaces(said)}>
        {said}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  above: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  below: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
