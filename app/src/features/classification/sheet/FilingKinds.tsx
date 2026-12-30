import { StyleSheet, View } from 'react-native';

import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { ChosenLayer } from '../ChosenLayer';
import { filingTexts } from '../filingTexts';
import { rowLabel } from '../tree/labels';

/** What an item is given in « Ranger », in the order shown. */
export const FILING_KINDS = ['category', 'type', 'tags'] as const;
export type FilingKind = (typeof FILING_KINDS)[number];

/** The share of the line each one takes: a category has the longest names. */
const shares: Record<FilingKind, number> = { category: 1.25, type: 1, tags: 0.8 };

/** The edge of ink of the open kind, and of the field being typed in: no token for a line's width. */
export const EDGE = 2;

type Props = {
  /** What the draft holds of each. */
  values: Record<FilingKind, string>;
  /** The draft holds two categories at least. */
  several: boolean;
  open: FilingKind;
  onOpen: (kind: FilingKind) => void;
  /** Another kind would empty the field, whose text a creation may still need. */
  disabled: boolean;
};

/**
 * The three kinds with their value (filing-sheet design D6), the open one with an edge of ink: side by
 * side, each on one line; one under the other at the accessibility sizes, nothing being cut.
 */
export function FilingKinds({ values, several, open, onOpen, disabled }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  return (
    <View
      testID="filing-kinds"
      style={{ flexDirection: large ? 'column' : 'row', gap: theme.spacing.sm }}
    >
      {FILING_KINDS.map((kind) => {
        const selected = kind === open;
        const name = filingTexts[kind === 'category' && several ? 'categories' : kind];
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={rowLabel([name, values[kind]])}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onOpen(kind)}
            style={({ pressed }) => [
              styles.kind,
              large ? null : { flexBasis: 0, flexGrow: shares[kind] },
              {
                gap: theme.spacing.xxs,
                minHeight: theme.sizes.target,
                padding: theme.spacing.md,
                borderRadius: theme.radius.card,
                borderColor: theme.colors.surface,
                backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
              },
            ]}
          >
            <ChosenLayer
              chosen={selected}
              edge={EDGE}
              style={[
                styles.edge,
                { borderRadius: theme.radius.card, borderColor: theme.colors.text },
              ]}
            />
            <ThemedText size="caption" color="textMuted">
              {name}
            </ThemedText>
            <ThemedText size="callout" weight="semibold" numberOfLines={large ? undefined : 1}>
              {values[kind]}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  kind: {
    borderWidth: EDGE,
    justifyContent: 'center',
  },
  edge: {
    borderWidth: EDGE,
  },
});
