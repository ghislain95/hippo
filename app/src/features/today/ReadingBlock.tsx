import { Pressable, StyleSheet, View } from 'react-native';

import { ItemCard } from '@/features/library/ItemCard';
import { useOpenLibrary } from '@/features/library/openLibrary';
import type { LibraryEntry } from '@/features/offline/queries';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  entries: LibraryEntry[];
  /** The number of items to read of the library. */
  total: number;
};

/** « À lire » (RG-100): the newest items ready to read, and the library on all of them. */
export function ReadingBlock({ entries, total }: Props) {
  const theme = useTheme();
  const openLibrary = useOpenLibrary();
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={[styles.header, { columnGap: theme.spacing.md }]}>
        <ThemedText size="subheading" weight="bold" accessibilityRole="header">
          À lire
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={() => openLibrary({ readStatus: 'to_read' })}
          style={({ pressed }) => [
            styles.all,
            { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <ThemedText size="callout" color="accent">
            {`Tout voir (${total})`}
          </ThemedText>
        </Pressable>
      </View>
      {entries.map((entry) => (
        <ItemCard key={entry.summary.id} entry={entry} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  all: {
    justifyContent: 'center',
  },
});
