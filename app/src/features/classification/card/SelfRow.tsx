import { createContext, use } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/ui/Badge';
import { symbolOf } from '@/ui/categoryIcons';
import { categoryColour, categoryFill, tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useIndentation } from '@/ui/indentation';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { cardTexts, selfLabel } from './cardTexts';

/** What the card tells the row of its category, and that row alone. */
export type Self = {
  /** As it is typed. */
  name: string;
  colour: string;
  icon: string;
  isNew: boolean;
  /** « Maison › Ménage »: the one it is under, with those above it; null at the first level. */
  path: string | null;
  /** It has subcategories, which follow it. */
  follows: boolean;
};

const SelfContext = createContext<Self | null>(null);

/** Around the list: a letter typed draws the row of the category again, and no other. */
export const SelfScope = SelfContext.Provider;

/** The category itself in the tree, right under its place: read, never pressed (category-card D3). */
export function SelfRow({ depth }: { depth: number }) {
  const self = use(SelfContext);
  const { colors, radius, scheme, sizes, spacing } = useTheme();
  const paddingLeft = useIndentation(depth);
  if (self === null) {
    return null;
  }
  const { colour, icon, isNew, path, follows } = self;
  const name = self.name.trim() || cardTexts.yourCategory;
  const { fill, on } = categoryFill(colour);
  return (
    <View
      testID="card-self"
      accessible
      accessibilityRole="text"
      accessibilityLabel={selfLabel(name, isNew, path, follows)}
      style={[
        styles.row,
        {
          gap: spacing.md,
          minHeight: sizes.shelf,
          paddingVertical: spacing.sm,
          paddingRight: spacing.lg,
          paddingLeft,
          backgroundColor: tint(categoryColour(colour, scheme, colors.accent), colors.surface),
        },
      ]}
    >
      <View style={{ padding: spacing.xs, borderRadius: radius.tile, backgroundColor: fill }}>
        <Icon name={symbolOf(icon)} size="body" tintColor={on} />
      </View>
      <View style={[styles.texts, { columnGap: spacing.sm, rowGap: spacing.xxs }]}>
        <ThemedText weight="semibold" style={styles.name}>
          {name}
        </ThemedText>
        <Badge label={isNew ? cardTexts.isNew : cardTexts.isHere} color="text" />
        {follows ? (
          <ThemedText size="caption" color="textMuted" style={styles.follows}>
            {cardTexts.subcategoriesFollow}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  texts: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  name: {
    flexShrink: 1,
  },
  follows: {
    flexBasis: '100%',
  },
});
