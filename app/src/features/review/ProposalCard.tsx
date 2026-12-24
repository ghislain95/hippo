import { StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { Button } from '@/ui/Button';
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { proposalKicker, reasonText } from './texts';
import {
  proposalKey,
  proposalLabel,
  treatedLines,
  type ProposalRef,
  type Treatment,
} from './treated';

export type ShownProposal = {
  ref: ProposalRef;
  /** The `item_count` the review answered. */
  count: number;
  /** « Sous Infra & DevOps · 3 éléments », « 4 éléments ». */
  line: string;
  reason: string | null;
};

type Props = {
  proposal: ShownProposal;
  /** What was done to it on this screen: drawn with a success edge, without its buttons. */
  treatment: Treatment | undefined;
  /** A write waits: the gestures do nothing. */
  disabled: boolean;
  onAccept: () => void;
  onRename: () => void;
  onMerge: () => void;
  /** On a card: what goes on from it, for VoiceOver. None in the list. */
  actions?: readonly SpokenAction[];
  /** It took the place of another card: VoiceOver goes to it. */
  takesFocus?: boolean;
  /** On a card: its place, « 3 sur 12 », for VoiceOver. */
  place?: string;
};

const NO_ACTION: readonly SpokenAction[] = [];

/**
 * A proposal of the AI (mockup R2, review design D6): its kind, name, place and count, reason, and
 * one gesture per button.
 */
export function ProposalCard({
  proposal,
  treatment,
  disabled,
  onAccept,
  onRename,
  onMerge,
  actions = NO_ACTION,
  takesFocus = false,
  place,
}: Props) {
  const theme = useTheme();
  const view = useFocusWhen(takesFocus);
  const onCard = place !== undefined;
  const { ref, line } = proposal;
  const name = oneLine(ref.name);
  const reason = reasonText(proposal.reason);
  const treated =
    treatment === undefined ? null : treatedLines(ref, treatment, { line, count: proposal.count });
  const title = treated === null ? name : treated.title;
  const gestures: [string, () => void, 'primary' | 'secondary'][] = [
    ['Accepter', onAccept, 'primary'],
    ['Renommer', onRename, 'secondary'],
    ['Fusionner', onMerge, 'secondary'],
  ];

  const edge = treated === null ? theme.colors.warning : theme.colors.success;

  return (
    <View
      testID={`proposal:${proposalKey(ref)}`}
      style={{
        // As high as the card of an item: the next one, behind, shows only by its edge.
        ...(onCard ? styles.whole : {}),
        gap: theme.spacing.sm,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.colors.border,
        // The edge of mockup R2: warning while proposed, success once treated.
        borderLeftWidth: theme.sizes.edge,
        borderLeftColor: edge,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View
        ref={view}
        accessible
        {...menuAccessibility(actions)}
        accessibilityLabel={proposalLabel(ref, treatment, {
          line,
          count: proposal.count,
          reason: proposal.reason,
        })}
        accessibilityValue={place === undefined ? undefined : { text: place }}
        style={{ gap: theme.spacing.xxs }}
      >
        <ThemedText
          size="caption"
          weight="bold"
          color={treated === null ? 'warning' : 'success'}
          style={styles.kicker}
        >
          {treated === null ? proposalKicker(ref.kind) : treated.kicker}
        </ThemedText>
        {onCard ? (
          <Title size="subheading">{title}</Title>
        ) : (
          <ThemedText weight="semibold">{title}</ThemedText>
        )}
        <ThemedText size="callout" color="textMuted">
          {treated === null ? line : treated.line}
        </ThemedText>
        {treated !== null || reason === null ? null : (
          <ThemedText size="callout" color="textMuted">
            {reason}
          </ThemedText>
        )}
      </View>
      {treated !== null ? null : (
        <View testID="proposal-gestures" style={[styles.buttons, { columnGap: theme.spacing.sm }]}>
          {gestures.map(([verb, run, kind]) => (
            <Button
              key={verb}
              label={verb}
              kind={kind}
              accessibilityLabel={`${verb} ${name}`}
              disabled={disabled}
              // One row (R2), as long as each word is whole: they wrap otherwise.
              fill="grow"
              onPress={run}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  whole: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  kicker: {
    textTransform: 'uppercase',
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
