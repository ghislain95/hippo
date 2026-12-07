import { StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { Button } from '@/ui/Button';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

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
  /** « Sous Infra & DevOps · 3 éléments », « 4 éléments · fiche générique ». */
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
};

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
}: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const { ref, line } = proposal;
  const name = oneLine(ref.name);
  const reason = reasonText(proposal.reason);
  const treated =
    treatment === undefined ? null : treatedLines(ref, treatment, { line, count: proposal.count });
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
        accessible
        accessibilityLabel={proposalLabel(ref, treatment, {
          line,
          count: proposal.count,
          reason: proposal.reason,
        })}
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
        <ThemedText weight="semibold">{treated === null ? name : treated.title}</ThemedText>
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
        <View
          testID="proposal-gestures"
          style={[
            styles.buttons,
            { columnGap: theme.spacing.sm, flexWrap: accessibilitySize ? 'wrap' : 'nowrap' },
          ]}
        >
          {gestures.map(([verb, run, kind]) => (
            <Button
              key={verb}
              label={verb}
              kind={kind}
              accessibilityLabel={`${verb} ${name}`}
              disabled={disabled}
              // One row of equal buttons (R2); at the accessibility sizes they wrap instead.
              fill={accessibilitySize ? 'grow' : 'equal'}
              onPress={run}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: {
    textTransform: 'uppercase',
  },
  buttons: {
    flexDirection: 'row',
  },
});
