import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Entrance } from '@/ui/motion/Entrance';
import { ThemedText } from '@/ui/ThemedText';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

/** A labelled value of a fiche: a plain text, or what draws it (a link). */
export type Fact =
  { label: string; value: string; selectable?: boolean } | { label: string; content: ReactNode };

type Props = {
  facts: readonly Fact[];
  /** Label/value rows parted by hairlines (place, resource), or tiles side by side (recipe). */
  layout: 'rows' | 'tiles';
};

/**
 * The facts at the top of a fiche (I1, I2: rows; H2: tiles). A plain fact is read by VoiceOver
 * as one element, label then value. None: nothing is drawn. They arrive after the essential.
 */
export function Facts({ facts, layout }: Props) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  if (facts.length === 0) {
    return null;
  }
  if (layout === 'tiles') {
    return (
      <Entrance testID="fiche-facts" order={2} style={[styles.tiles, { gap: theme.spacing.sm }]}>
        {facts.map((fact) => (
          <View
            key={fact.label}
            testID="fiche-fact"
            {...grouped(fact)}
            style={[
              styles.tile,
              {
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
                borderRadius: theme.radius.control,
                paddingVertical: theme.spacing.sm,
                paddingHorizontal: theme.spacing.md,
              },
            ]}
          >
            <ThemedText size="caption" weight="semibold" color="textMuted">
              {fact.label}
            </ThemedText>
            {'value' in fact ? (
              <ThemedText weight="semibold" selectable={fact.selectable}>
                {fact.value}
              </ThemedText>
            ) : (
              fact.content
            )}
          </View>
        ))}
      </Entrance>
    );
  }
  return (
    <Entrance testID="fiche-facts" order={2}>
      {facts.map((fact, index) => (
        <View
          key={fact.label}
          testID="fiche-fact"
          {...grouped(fact)}
          style={[
            stacked ? null : styles.row,
            {
              gap: stacked ? theme.spacing.xxs : theme.spacing.md,
              paddingVertical: theme.spacing.md,
              borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <ThemedText size="callout" color="textMuted" style={stacked ? null : styles.label}>
            {fact.label}
          </ThemedText>
          <View style={styles.value}>
            {'value' in fact ? (
              <ThemedText selectable={fact.selectable}>{fact.value}</ThemedText>
            ) : (
              fact.content
            )}
          </View>
        </View>
      ))}
    </Entrance>
  );
}

/** A plain fact is one element for VoiceOver; one holding a control is not, to keep it reachable. */
function grouped(fact: Fact): { accessible?: boolean } {
  return 'value' in fact ? { accessible: true } : {};
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    // A long value wraps inside its tile rather than running off the screen.
    maxWidth: '100%',
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  label: {
    flexBasis: '34%',
    flexShrink: 0,
  },
  value: {
    flex: 1,
  },
});
