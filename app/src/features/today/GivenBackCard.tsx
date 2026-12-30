import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { cardLabel } from '@/features/library/itemText';
import type { LibraryEntry } from '@/features/offline/queries';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { ZoomLink } from '@/ui/ZoomLink';

import { SmallCard } from './SmallCard';

type Props = {
  entry: LibraryEntry;
  /** Under its title, why it is here: « Capturé il y a 2 mois, toujours à lire ». */
  said: string;
  testID: string;
};

/**
 * An item that Aujourd'hui gives back, forgotten (RG-151) or in a bottle (RG-167): one button, from which
 * its fiche grows, and nothing else, neither swipe, menu nor buttons under it. Once opened, its item may
 * not be here any more: the fiche closes to the middle of the screen (cards-that-open design D3). The
 * caller keys it by its item.
 */
export function GivenBackCard({ entry, said, testID }: Props) {
  const theme = useTheme();
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);

  return (
    <ZoomLink href={{ pathname: '/item/[id]', params: { id: entry.summary.id } }}>
      <Pressable
        testID={testID}
        // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
        role="button"
        accessibilityLabel={`${cardLabel(entry)}, ${said.charAt(0).toLowerCase()}${said.slice(1)}`}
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
          <ThemedText size="caption">{said}</ThemedText>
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
