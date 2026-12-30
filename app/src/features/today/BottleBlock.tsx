import { View } from 'react-native';

import type { Bottle } from '@/features/offline/queries';
import { InkStroke } from '@/ui/art/InkStroke';
import { formatDay } from '@/ui/dates';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { GivenBackCard } from './GivenBackCard';
import { BOTTLE_NAME } from './scene/BottlePress';

type Props = {
  bottle: Bottle;
  /** The day it is shown on. */
  now: number;
};

/**
 * What the bottle on the sea held (RG-167, sea-fantasies design D3): an item read long ago, and when it
 * was last read. Under the scene, in the `Fold` that the bottle opens.
 */
export function BottleBlock({ bottle: { entry, readAt }, now }: Props) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View>
        <Title size="subheading" accessibilityRole="header">
          {BOTTLE_NAME}
        </Title>
        <InkStroke />
      </View>
      <GivenBackCard
        key={entry.summary.id}
        testID="bottle-card"
        entry={entry}
        said={`Lu le ${formatDay(readAt, now)}, et gardé depuis`}
      />
    </View>
  );
}
