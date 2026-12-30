import { StyleSheet, View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import { useAmbient } from '@/ui/art/useAmbient';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title, useTitleStyle } from '@/ui/Title';
import { useNow } from '@/ui/useNow';

import { SettingsRow } from './SettingsRow';
import {
  analysisTexts,
  costCaption,
  costLabel,
  costPercent,
  formatUsd,
  queueLabel,
  queueLevel,
  statsAgeText,
} from './statsText';
import { Tank } from './Tank';
import { PENDING_LABEL, PENDING_VALUE } from './texts';
import type { StatsView } from './useStats';

/**
 * The cost of the month and the queue of the night (RG-82, bare-screens design D5), from the last
 * statistics of the session, dated when a newer read failed; without any, « Disponible avec le réseau ».
 */
export function TanksSection({ view }: { view: StatsView }) {
  const theme = useTheme();
  const now = useNow('minute');
  const { stats, answeredAt, stale, pending } = view;
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FoldRows gap={theme.spacing.sm}>
        {stats === null && !pending ? (
          <View
            key="note"
            style={{
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.control,
            }}
          >
            <SettingsRow label={analysisTexts.title} value={menuTexts.needsNetwork} />
          </View>
        ) : (
          <Tanks key="tanks" stats={stats} />
        )}
      </FoldRows>
      <Fold open={stale && answeredAt !== null} gap={theme.spacing.sm}>
        <ThemedText
          size="caption"
          color="textMuted"
          style={{ paddingHorizontal: theme.spacing.lg }}
        >
          {answeredAt === null ? null : statsAgeText(answeredAt, now)}
        </ThemedText>
      </Fold>
    </View>
  );
}

/** The same two before the answer and with it: only what they say, and their water, change. */
function Tanks({ stats }: Pick<StatsView, 'stats'>) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  // Without `scroll`: the alert that unfolds above would leave a wrong place. They rest after their minute.
  const { moves } = useAmbient();
  const figure = useTitleStyle('heading');
  const percent = stats === null ? undefined : costPercent(stats);
  const spent = stats !== null && (stats.budget_reached || percent === 100);
  return (
    <View testID="tanks" style={[stacked ? null : styles.beside, { gap: theme.spacing.md }]}>
      <Tank
        testID="tank-cost"
        figure={
          <Title size="heading">
            {stats === null ? PENDING_VALUE : formatUsd(stats.month_cost_usd)}
          </Title>
        }
        caption={stats === null ? analysisTexts.cost : costCaption(stats)}
        label={stats === null ? `${analysisTexts.cost} : ${PENDING_LABEL}` : costLabel(stats)}
        percent={percent}
        level={(percent ?? 0) / 100}
        water={spent ? 'spent' : 'cost'}
        sea="far"
        moves={moves}
      />
      <Tank
        testID="tank-night"
        figure={
          stats === null ? (
            <Title size="heading">{PENDING_VALUE}</Title>
          ) : (
            <RollingNumber value={stats.queue_size} style={figure} />
          )
        }
        caption={analysisTexts.queueCaption}
        label={
          stats === null
            ? `${analysisTexts.queue} : ${PENDING_LABEL}`
            : queueLabel(stats.queue_size)
        }
        level={stats === null ? 0 : queueLevel(stats.queue_size)}
        water="night"
        sea="middle"
        moves={moves}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  beside: {
    flexDirection: 'row',
  },
});
