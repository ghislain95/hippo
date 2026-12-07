import { StyleSheet, View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import { ProgressBar } from '@/ui/ProgressBar';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { SettingsRow } from './SettingsRow';
import { SettingsSection } from './SettingsSection';
import { PENDING_VALUE } from './texts';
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
  if (stats === null) {
    return (
      <SettingsSection title="Analyse">
        {pending ? (
          [
            <SettingsRow key="queue" label={analysisTexts.queue} value={PENDING_VALUE} />,
            <SettingsRow key="cost" label={analysisTexts.cost} value={PENDING_VALUE} />,
          ]
        ) : (
          <NoteRow text={menuTexts.needsNetwork} />
        )}
      </SettingsSection>
    );
  }
  return (
    <SettingsSection
      title="Analyse"
      footnote={stale && answeredAt !== null ? statsAgeText(answeredAt, now) : null}
    >
      <SettingsRow label={analysisTexts.queue} value={queueText(stats.queue_size)} />
      <CostRow stats={stats} />
    </SettingsSection>
  );
}

function CostRow({ stats }: { stats: NonNullable<StatsView['stats']> }) {
  const theme = useTheme();
  const full = stats.budget_reached || costPercent(stats) === 100;
  return (
    <View
      accessible
      accessibilityLabel={costLabel(stats)}
      style={{
        gap: theme.spacing.sm,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.md,
      }}
    >
      <View style={[styles.line, { columnGap: theme.spacing.md }]}>
        <ThemedText>{analysisTexts.cost}</ThemedText>
        <ThemedText color={full ? 'danger' : 'textMuted'}>{costText(stats)}</ThemedText>
      </View>
      <ProgressBar
        percent={costPercent(stats)}
        colour={full ? theme.colors.danger : theme.colors.accent}
        height="bar"
      />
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
