import { View } from 'react-native';

import type { LibraryEntry } from '@/features/offline/queries';
import { InkStroke } from '@/ui/art/InkStroke';
import { formatSince } from '@/ui/dates';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { GivenBackCard } from './GivenBackCard';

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
  const waited = formatSince(Date.parse(entry.summary.created_at), now);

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
      <GivenBackCard
        key={entry.summary.id}
        testID="forgotten-card"
        entry={entry}
        said={`Capturé ${waited}, toujours à lire`}
      />
    </View>
  );
}
