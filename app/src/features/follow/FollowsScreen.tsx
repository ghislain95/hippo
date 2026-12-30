import { View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useFollows } from '@/features/offline/useFollows';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { FollowCard } from './FollowCard';
import { countText, listTexts } from './texts';
import { followList, type ListRow } from './view';

/**
 * « Nouvelles suivies » (RG-128, news-follow design D14): how many are followed, those that moved
 * this morning first, then the stopped ones, each with its mornings on a thread of ink (news-screens
 * design D1). Read in the copy, without network; no notification.
 */
export function FollowsScreen() {
  const theme = useTheme();
  const now = useNow();
  const { value, unavailable } = useFollows();
  const gate = useCopyGate(unavailable);
  const list = value === undefined ? null : followList(value, now);

  return (
    <Screen testID="follows-screen">
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : list === null ? null : list.active.length + list.stopped.length === 0 ? (
        <StateMessage icon="newspaper" title={listTexts.none} text={listTexts.howToFollow} />
      ) : (
        // Their ink is drawn as the page opens, not when it is come back to.
        <EntranceScope>
          <View style={{ gap: theme.spacing.xl }}>
            <ThemedText size="callout" color="textMuted">
              {countText(list.count)}
            </ThemedText>
            <Part title={listTexts.active} rows={list.active} now={now} />
            <Part
              title={listTexts.stopped}
              rows={list.stopped}
              now={now}
              after={list.active.length}
            />
          </View>
        </EntranceScope>
      )}
    </Screen>
  );
}

/** How far the shadow of a card goes (points). */
const SHADOW = 16;

/**
 * « Suivies » or « Arrêtées », and their stories; nothing without any. A story that goes from one to the
 * other folds in the first and unfolds in the second. `after`: how many come before.
 */
function Part({
  title,
  rows,
  now,
  after = 0,
}: {
  title: string;
  rows: ListRow[];
  now: number;
  after?: number;
}) {
  const theme = useTheme();
  return (
    <Fold
      open={rows.length > 0}
      gap={theme.spacing.xl}
      bleed={SHADOW}
      style={{ gap: theme.spacing.md }}
    >
      <ThemedText
        size="caption"
        weight="semibold"
        color="textMuted"
        accessibilityRole="header"
        style={{ paddingHorizontal: theme.spacing.xs }}
      >
        {title}
      </ThemedText>
      <FoldRows gap={theme.spacing.md} bleed={SHADOW}>
        {rows.map((row, index) => (
          <FollowCard key={row.follow.id} row={row} now={now} order={after + index} />
        ))}
      </FoldRows>
    </Fold>
  );
}
