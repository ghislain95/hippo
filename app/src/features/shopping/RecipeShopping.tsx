import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { keptPortions, type Servings } from '@/features/recipe/servings';
import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { ListedRecipe } from './recipe';
import { ficheTexts, inListText, listedText, updateText } from './texts';

type Props = {
  servings: Servings | null;
  /** The portions the fiche shows. */
  chosen: number;
  /** The recipe as the list holds it; null when it is not in it. */
  listed: ListedRecipe | null;
  /** Opens the sheet of the recipe, whatever the button says. */
  onOpen: () => void;
};

/**
 * Under the ingredients of a recipe (shopping-list design D6): puts it in the list, or says that it
 * is there, at these portions or at others.
 */
export function RecipeShopping({ servings, chosen, listed, onOpen }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const same = listed !== null && keptPortions(servings, listed) === chosen;
  const filled = listed !== null && !same;
  const colour = filled ? theme.onAccent : theme.colors.accent;
  const label =
    listed === null
      ? ficheTexts.add
      : same
        ? inListText(servings, chosen)
        : updateText(servings, chosen);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        onPress={onOpen}
        drop={null}
        style={({ pressed }) => [
          styles.button,
          {
            gap: theme.spacing.sm,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
            borderRadius: theme.radius.control,
            backgroundColor: filled
              ? theme.colors.accent
              : tint(theme.colors.accent, theme.colors.surface),
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <Icon name={same ? 'checkmark' : 'cart'} size="body" tintColor={colour} />
        <ThemedText weight="semibold" style={[styles.label, { color: colour }]}>
          {label}
        </ThemedText>
      </Pressable>
      {listed === null ? null : (
        <View style={[styles.under, { columnGap: theme.spacing.sm }]}>
          {same ? null : (
            <ThemedText size="caption" color="textMuted">
              {listedText(servings, listed)}
            </ThemedText>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/shopping')}
            drop={null}
            style={({ pressed }) => [
              styles.seeList,
              { minHeight: theme.sizes.target, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <ThemedText size="caption" weight="semibold" color="accent">
              {ficheTexts.seeList}
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
  under: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  seeList: {
    justifyContent: 'center',
  },
});
