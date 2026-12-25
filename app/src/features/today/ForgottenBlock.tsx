import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { cardLabel } from '@/features/library/itemText';
import type { LibraryEntry } from '@/features/offline/queries';
import { InkStroke } from '@/ui/art/InkStroke';
import { formatSince } from '@/ui/dates';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { SmallCard } from './SmallCard';

type Props = {
  entry: LibraryEntry;
  /** The day it is shown on. */
  now: number;
};

/**
 * « Remonté à la surface »: an item to read captured long ago (RG-151), shaped as a small card of
 * « À lire », with how long it has waited. One button and nothing else: neither swipe, menu nor
 * buttons under it. It opens by an ordinary push, not by the zoom: once opened, its item is « En
 * cours » and another one is here (today-scene design D7, D8).
 */
export function ForgottenBlock({ entry, now }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { summary } = entry;
  const waited = `${formatSince(Date.parse(summary.created_at), now)}, toujours à lire`;

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View>
        <Title size="subheading" accessibilityRole="header" rises="part">
          Remonté à la surface
        </Title>
        <InkStroke />
      </View>
      <Pressable
        // Another item is another card: it never inherits a press, nor an image that did not load.
        key={summary.id}
        testID="forgotten-card"
        accessibilityRole="button"
        accessibilityLabel={`${cardLabel(entry)}, capturé ${waited}`}
        onPress={() => router.navigate({ pathname: '/item/[id]', params: { id: summary.id } })}
        raised="card"
        style={({ pressed }) => [
          styles.card,
          {
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ]}
      >
        <SmallCard entry={entry}>
          <ThemedText size="caption">{`Capturé ${waited}`}</ThemedText>
        </SmallCard>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
