import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useFollows } from '@/features/offline/useFollows';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { countText, listTexts } from './texts';
import { followList, type ListRow } from './view';

/**
 * « Nouvelles suivies » (RG-128, news-follow design D14): how many are followed, those that moved
 * this morning first, then the stopped ones; each opens its thread. Read in the copy, without
 * network; no notification.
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
        <View style={{ gap: theme.spacing.xl }}>
          <ThemedText size="callout" color="textMuted">
            {countText(list.count)}
          </ThemedText>
          <Part title={listTexts.active} rows={list.active} />
          <Part title={listTexts.stopped} rows={list.stopped} />
        </View>
      )}
    </Screen>
  );
}

/** « Suivies » or « Arrêtées », and their rows; nothing without any. */
function Part({ title, rows }: { title: string; rows: ListRow[] }) {
  const theme = useTheme();
  const router = useRouter();
  if (rows.length === 0) {
    return null;
  }
  return (
    <View style={{ gap: theme.spacing.xs }}>
      <ThemedText
        size="caption"
        weight="semibold"
        color="textMuted"
        accessibilityRole="header"
        style={{ paddingHorizontal: theme.spacing.xs }}
      >
        {title}
      </ThemedText>
      <View
        style={[
          styles.group,
          {
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        {rows.map(({ follow, caption, fresh }, index) => (
          <Pressable
            key={follow.id}
            testID="follow-row"
            accessibilityRole="button"
            accessibilityLabel={`${follow.title}, ${caption}`}
            onPress={() =>
              router.navigate({ pathname: '/follows/[id]', params: { id: follow.id } })
            }
            style={({ pressed }) => [
              styles.row,
              {
                gap: theme.spacing.md,
                minHeight: theme.sizes.target,
                paddingHorizontal: theme.spacing.lg,
                paddingVertical: theme.spacing.md,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: theme.colors.border,
                // As `RowAction`: a pressed background would take the caption under 4.5:1.
                opacity: pressed ? 0.6 : 1,
              },
            ]}
          >
            <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
              <ThemedText weight="semibold">{follow.title}</ThemedText>
              <ThemedText
                size="caption"
                color={fresh ? 'accent' : 'textMuted'}
                weight={fresh ? 'semibold' : 'regular'}
              >
                {caption}
              </ThemedText>
            </View>
            <Icon name="chevron.right" />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
});
