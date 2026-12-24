import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { OpenLibrary } from '@/features/library/openLibrary';
import { Button } from '@/ui/Button';
import { itemCount } from '@/ui/itemCount';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { DiveCard } from './DiveCard';
import { ON_DIVE } from './light';
import type { Parts } from './places';
import { holdsMore } from './stops';
import type { ShownStop } from './useStops';

type Props = ShownStop & {
  /** Its height and the sizes of its parts: none at the accessibility sizes, where they are free. */
  height: number | undefined;
  parts: Parts | undefined;
  open: OpenLibrary;
};

/**
 * A stop of « Plonger » (dive design D1, D2): its period and its number, its cards on the left then on
 * the right, and « Tout voir » when it holds more. Each part is as high as `partsOf` says.
 */
export const DiveStopView = memo(function DiveStopView({
  stop,
  entries,
  height,
  parts,
  open,
}: Props) {
  const theme = useTheme();
  const { title, count, period } = stop;
  return (
    <View testID="dive-stop" style={{ height, paddingHorizontal: theme.spacing.lg }}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${title}, ${itemCount(count)}`}
        style={{
          height: parts?.heading,
          gap: theme.spacing.xs,
          paddingTop: theme.spacing.xl,
          paddingBottom: theme.spacing.lg,
        }}
      >
        <Title
          size="subheading"
          // The mascot is on its right: the longest name, at the largest size, gives way a little.
          {...(parts === undefined
            ? null
            : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 })}
          style={[styles.onWater, { maxWidth: parts?.title.width }]}
        >
          {title}
        </Title>
        <ThemedText size="callout" style={styles.onWater}>
          {itemCount(count)}
        </ThemedText>
      </View>
      {entries.map((entry, index) => (
        <DiveCard
          key={entry.summary.id}
          entry={entry}
          place={{
            ...parts?.card,
            marginTop: index === 0 ? 0 : (parts?.betweenCards ?? theme.spacing.lg),
            alignSelf:
              parts === undefined ? undefined : index % 2 === 0 ? 'flex-start' : 'flex-end',
          }}
        />
      ))}
      {holdsMore(stop) ? (
        // The button has a margin of its own, 8 of the 12 points above it.
        <View style={{ width: parts?.card.width, paddingTop: theme.spacing.xs }}>
          <Button
            label="Tout voir"
            accessibilityLabel={`Tout voir, ${title}`}
            kind="secondary"
            ground="dark"
            onPress={() => open({ kind: 'period', title, ...period }, { over: true })}
          />
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  onWater: {
    color: ON_DIVE,
  },
});
