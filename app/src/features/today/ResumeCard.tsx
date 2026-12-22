import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import {
  categoryPath,
  metaParts,
  minutesLeft,
  NO_BREAK_SPACE,
  percentRead,
  percentText,
} from '@/features/library/itemText';
import { Pressable } from '@/ui/motion/Pressable';
import { ProgressBar } from '@/ui/ProgressBar';
import type { LibraryEntry } from '@/features/offline/queries';
import { categoryColour, tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  entry: LibraryEntry;
};

/** « Reprendre la lecture »: the item read last (RG-101), as one button that opens it. */
export function ResumeCard({ entry }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary, category } = entry;
  const colour = categoryColour(category?.color, theme.scheme, theme.colors.accent);
  const percent = percentRead(summary);
  const minutes = minutesLeft(summary);
  const meta = [
    categoryPath(category),
    entry.contentTypeName ?? metaParts({ ...summary, reading_minutes: null }, null)[0],
    minutes === null ? null : `encore${NO_BREAK_SPACE}~${minutes}${NO_BREAK_SPACE}min`,
  ].filter((part) => part != null);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={['Reprendre la lecture', summary.title, ...meta, `en cours, ${percent} %`]
        .join(', ')
        .replaceAll(NO_BREAK_SPACE, ' ')}
      onPress={() => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } })}
      style={({ pressed }) => [
        styles.card,
        {
          gap: theme.spacing.xs,
          padding: theme.spacing.lg,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : tint(colour, theme.colors.surface),
        },
      ]}
    >
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <Icon name="clock" color="accent" />
        <ThemedText size="caption" weight="semibold" color="accent" style={styles.grow}>
          Reprendre la lecture
        </ThemedText>
        <Icon name="chevron.right" />
      </View>
      <ThemedText weight="semibold">{summary.title}</ThemedText>
      <ThemedText size="caption" color="textMuted">
        {meta.join(' · ')}
      </ThemedText>
      <View style={[styles.row, { gap: theme.spacing.sm, marginTop: theme.spacing.xs }]}>
        <View style={styles.grow}>
          <ProgressBar percent={percent} colour={colour} height="bar" />
        </View>
        <ThemedText size="caption" color="textMuted">
          {percentText(summary)}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  grow: {
    flex: 1,
  },
});
