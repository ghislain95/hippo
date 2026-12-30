import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { menuAccessibility, type SpokenAction } from '@/ui/menuAccessibility';
import { Fold } from '@/ui/motion/Fold';
import { Turned } from '@/ui/motion/Turned';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { ProposalFan } from './ProposalFan';
import { ProposalName } from './ProposalName';
import { otherItems, proposalKicker, reasonText } from './texts';
import {
  proposalKey,
  proposalLabel,
  treatedLines,
  type ProposalRef,
  type Treatment,
} from './treated';
import { useProposalItems } from './useProposalItems';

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
  /** On a card: it is the one in front. */
  inFront?: boolean;
  onNameLaidOut?: () => void;
  /** Its name is being changed on it: what is done of the one typed. Null otherwise. */
  naming?: Pick<ComponentProps<typeof ProposalName>, 'onAccept' | 'onCancel' | 'block'> | null;
};

/** How many of its items are named. */
const NAMED = 3;

const nothing = () => undefined;

const NO_ACTION: readonly SpokenAction[] = [];

/**
 * A proposal of the AI (mockup R2, review design D6): its kind, name, place and count, reason, the items
 * it is about (news-screens design D5), and one gesture per button. On a card, its covers are in a fan and
 * its name is changed there. Once treated, what it no longer says folds in the list; on a card, which the
 * deck measures, it is gone at once.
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
  inFront = false,
  onNameLaidOut = nothing,
  naming = null,
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const onCard = place !== undefined;
  const isNamed = naming !== null && treatment === undefined;
  // Its field is gone: VoiceOver comes back to the card.
  const [wasNamed, setWasNamed] = useState(false);
  if (isNamed && !wasNamed) {
    setWasNamed(true);
  }
  const view = useFocusWhen(!isNamed && (takesFocus || (inFront && wasNamed)));
  const { ref, line } = proposal;
  const name = oneLine(ref.name);
  const reason = reasonText(proposal.reason);
  const entries = useProposalItems(ref, treatment !== undefined);
  const titles = entries.slice(0, NAMED).map(({ summary }) => summary.title);
  const others = titles.length === 0 ? null : otherItems(proposal.count, titles.length);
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
        // Its field stays where its name was, whatever is under it.
        ...(isNamed ? styles.top : {}),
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
        // Without it, iOS would touch its middle for a double tap: its name, which is then changed.
        onAccessibilityTap={nothing}
        accessibilityLabel={[
          proposalLabel(ref, treatment, { line, count: proposal.count, reason: proposal.reason }),
          ...titles,
          others,
        ]
          .filter((part) => part !== null)
          .join(', ')}
        accessibilityValue={place === undefined ? undefined : { text: place }}
        style={{ gap: theme.spacing.xxs }}
      >
        <Turned face={treated === null}>
          <View style={{ gap: theme.spacing.xxs }}>
            <ThemedText
              size="caption"
              weight="bold"
              color={treated === null ? 'warning' : 'success'}
              style={styles.kicker}
            >
              {treated === null ? proposalKicker(ref.kind) : treated.kicker}
            </ThemedText>
            {isNamed ? null : onCard && treated === null && !large ? (
              // For the finger: VoiceOver has « Renommer ».
              <Pressable
                testID="proposal-title"
                accessible={false}
                disabled={disabled}
                onPress={onRename}
                style={({ pressed }) => [
                  styles.name,
                  {
                    gap: theme.spacing.sm,
                    minHeight: theme.sizes.target,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                <Title size="subheading" style={styles.title}>
                  {title}
                </Title>
                <Icon name="pencil" size="callout" />
              </Pressable>
            ) : onCard ? (
              <Title size="subheading">{title}</Title>
            ) : (
              <ThemedText weight="semibold">{title}</ThemedText>
            )}
            <ThemedText size="callout" color="textMuted">
              {treated === null ? line : treated.line}
            </ThemedText>
          </View>
        </Turned>
        <Fold open={treated === null && reason !== null} still={onCard} gap={theme.spacing.xxs}>
          <ThemedText size="callout" color="textMuted">
            {reason}
          </ThemedText>
        </Fold>
      </View>
      {isNamed ? (
        <ProposalName proposal={ref} disabled={disabled} onLaidOut={onNameLaidOut} {...naming} />
      ) : null}
      {titles.length === 0 ? null : (
        <View style={{ gap: theme.spacing.xs }}>
          {onCard && !large ? <ProposalFan entries={entries} opens={inFront} /> : null}
          {/* Read with the card. */}
          <View
            testID="proposal-items"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ gap: theme.spacing.xxs }}
          >
            {titles.map((shown, index) => (
              <ThemedText key={index} size="callout" numberOfLines={large ? undefined : 1}>
                {shown}
              </ThemedText>
            ))}
            {others === null ? null : (
              <ThemedText size="caption" color="textMuted">
                {others}
              </ThemedText>
            )}
          </View>
        </View>
      )}
      <Fold open={treated === null && !isNamed} still={onCard} gap={theme.spacing.sm}>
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
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    justifyContent: 'flex-start',
  },
  whole: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  name: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  title: {
    flexShrink: 1,
  },
  kicker: {
    textTransform: 'uppercase',
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
