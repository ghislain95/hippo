import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cardLabel } from '@/features/library/itemText';
import type { LibraryEntry } from '@/features/offline/queries';
import { InkStroke } from '@/ui/art/InkStroke';
import { formatSince } from '@/ui/dates';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { ZoomLink } from '@/ui/ZoomLink';

import { SmallCard } from './SmallCard';

type Props = {
  entry: LibraryEntry;
  /** The day it is shown on. */
  now: number;
};

/**
 * « Remonté à la surface »: an item to read captured long ago (RG-151), shaped as a small card of
 * « À lire », with how long it has waited (today-scene design D8).
 */
export function ForgottenBlock({ entry, now }: Props) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View>
        <Title size="subheading" accessibilityRole="header" rises="part">
          Remonté à la surface
        </Title>
        <InkStroke />
      </View>
      {/* Another item is another card: it never inherits a press, an image that did not load, nor the
          fiche that closes. */}
      <ForgottenCard key={entry.summary.id} entry={entry} now={now} />
    </View>
  );
}

/**
 * One button, from which its fiche grows, and nothing else: neither swipe, menu nor buttons under it.
 * Once opened, its item is « En cours » and another one is here: the fiche closes to the middle of the
 * screen (cards-that-open design D3).
 */
function ForgottenCard({ entry, now }: Props) {
  const theme = useTheme();
  const { summary } = entry;
  const waited = `${formatSince(Date.parse(summary.created_at), now)}, toujours à lire`;
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);

  return (
    <ZoomLink href={{ pathname: '/item/[id]', params: { id: summary.id } }}>
      <Pressable
        testID="forgotten-card"
        // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
        role="button"
        accessibilityLabel={`${cardLabel(entry)}, capturé ${waited}`}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        raised="card"
        style={StyleSheet.flatten([
          styles.card,
          {
            borderRadius: theme.radius.card,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
          },
        ])}
      >
        <SmallCard entry={entry}>
          <ThemedText size="caption">{`Capturé ${waited}`}</ThemedText>
        </SmallCard>
      </Pressable>
    </ZoomLink>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
