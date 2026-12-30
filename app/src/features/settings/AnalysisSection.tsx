import { StyleSheet, View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import { Fold } from '@/ui/motion/Fold';
import { ProgressBar } from '@/ui/ProgressBar';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { SettingsRow } from './SettingsRow';
import { PENDING_LABEL, PENDING_VALUE } from './texts';
import {
  analysisTexts,
  costLabel,
  costPercent,
  costText,
  queueText,
  statsAgeText,
} from './statsText';
import type { StatsView } from './useStats';

/**
 * « Analyse » (RG-82, settings design D3): the nightly queue and the cost of the month with its
 * gauge, from the last statistics of the session, dated when a newer read failed; without any,
 * « Disponible avec le réseau ».
 */
export function AnalysisSection({ view }: { view: StatsView }) {
  const now = useNow('minute');
  const { stats, answeredAt, stale, pending } = view;
  if (stats === null && !pending) {
    return (
      <RowGroup title="Analyse">
        <NoteRow key="note" text={menuTexts.needsNetwork} />
      </RowGroup>
    );
  }
  // The same rows before the answer and with it: only what they say changes.
  return (
    <RowGroup
      title="Analyse"
      footnote={stale && answeredAt !== null ? statsAgeText(answeredAt, now) : null}
    >
      <SettingsRow
        key="queue"
        label={analysisTexts.queue}
        value={stats === null ? PENDING_VALUE : queueText(stats.queue_size)}
        count={stats?.queue_size}
      />
      <CostRow key="cost" stats={stats} />
    </RowGroup>
  );
}

/** The cost and its gauge, which comes with the answer. */
function CostRow({ stats }: Pick<StatsView, 'stats'>) {
  const theme = useTheme();
  const full = stats !== null && (stats.budget_reached || costPercent(stats) === 100);
  return (
    <View
      accessible
      accessibilityLabel={
        stats === null ? `${analysisTexts.cost} : ${PENDING_LABEL}` : costLabel(stats)
      }
      style={{
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
      }}
    >
      <View style={[styles.line, { columnGap: theme.spacing.md }]}>
        <ThemedText>{analysisTexts.cost}</ThemedText>
        <ThemedText color={full ? 'danger' : 'textMuted'}>
          {stats === null ? PENDING_VALUE : costText(stats)}
        </ThemedText>
      </View>
      <Fold testID="cost-gauge" open={stats !== null} gap={theme.spacing.sm}>
        {stats === null ? null : (
          <ProgressBar
            percent={costPercent(stats)}
            colour={full ? theme.colors.danger : theme.colors.accent}
            height="bar"
            moves
          />
        )}
      </Fold>
    </View>
  );
}

/** A muted line in place of the figures. */
function NoteRow({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        justifyContent: 'center',
        minHeight: theme.sizes.target,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
      }}
    >
      <ThemedText color="textMuted">{text}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});
