import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { useNewsWrites } from '@/features/news/useNewsWrites';
import { useDropProposal, useLessProposals } from '@/features/offline/useProposals';
import { gestureTexts } from '@/features/settings/texts';
import { Button } from '@/ui/Button';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { declineDone, lessDone, lessQuestion, lessReason, lessTexts } from './texts';

/**
 * Under the tech watch of the edition of Aujourd'hui (RG-141, dismiss-learns design D8): the first
 * proposal of less room the copy holds, « Moins » and « Non merci ». Each is a change of « Ta
 * veille »: sent at once, online only, one at a time, never queued. Answered, the proposal leaves
 * the copy and the next one shows; not answered, the line stays and says so. In the column of the end of
 * the edition, whose gap it takes.
 */
export function LessProposal() {
  const theme = useTheme();
  const proposals = useLessProposals().value;
  const proposal = proposals?.[0] ?? null;
  return (
    // Anew once they are read: the first is then simply there.
    <FoldRows key={proposals === undefined ? 'reading' : 'read'} gap={theme.spacing.xl}>
      {/* A new line for each topic: what the former one said does not stay. */}
      {proposal === null ? null : <ProposalLine key={proposal.topic_id} {...proposal} />}
    </FoldRows>
  );
}

type LineProps = { topic_id: number; name: string; dismissed: number };

function ProposalLine({ topic_id: topicId, name, dismissed }: LineProps) {
  const theme = useTheme();
  const { updateTopic } = useNewsWrites();
  const dropProposal = useDropProposal();
  const [sending, setSending] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const question = lessQuestion(name);
  const reason = lessReason(dismissed);

  const answer = async (body: { weight: 'less' } | { decline_less: true }) => {
    setSending(true);
    setUnsaved(false);
    const outcome = await updateTopic({ id: topicId, body });
    setSending(false);
    if (outcome.kind === 'done' || outcome.kind === 'gone') {
      // Gone: the topic is no longer followed, there is nothing left to propose. A copy that cannot
      // be written loses it at the next list.
      await dropProposal(topicId).catch(() => undefined);
      // The line leaves: VoiceOver is told what was done.
      if (outcome.kind === 'done') {
        AccessibilityInfo.announceForAccessibility(
          'weight' in body ? lessDone(name) : declineDone(name),
        );
      }
    } else if (outcome.kind !== 'busy') {
      setUnsaved(true);
      AccessibilityInfo.announceForAccessibility(gestureTexts.unsaved);
    }
  };

  return (
    <View
      testID="less-proposal"
      style={[
        styles.box,
        {
          gap: theme.spacing.md,
          padding: theme.spacing.lg,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${question} ${reason}`}
        style={{ gap: theme.spacing.xxs }}
      >
        <ThemedText weight="semibold">{question}</ThemedText>
        <ThemedText size="callout" color="textMuted">
          {reason}
        </ThemedText>
      </View>
      <Fold open={unsaved} gap={theme.spacing.md}>
        <ThemedText size="callout" color="danger">
          {gestureTexts.unsaved}
        </ThemedText>
      </Fold>
      <View style={[styles.buttons, { gap: theme.spacing.sm }]}>
        <Button
          label={lessTexts.less}
          kind="secondary"
          fill="grow"
          disabled={sending}
          onPress={() => void answer({ weight: 'less' })}
        />
        <Button
          label={lessTexts.decline}
          kind="secondary"
          fill="grow"
          disabled={sending}
          onPress={() => void answer({ decline_less: true })}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
