import { ScrollView, View } from 'react-native';

import type { CategoryRowOfTree } from '@/features/offline/categoryTree';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { oneLine, placeLabel } from './names';
import { OptionRow } from './OptionRow';

type Props = {
  /** The name typed, for « Placer « … » ». */
  name: string;
  /** The categories it can go under (`placeChoices`). */
  places: CategoryRowOfTree[];
  /** It has subcategories: they follow it. */
  follows: boolean;
  parentId: number | null | undefined;
  /** The first level, as it is called there; null when it cannot go there. */
  root?: string | null;
  onChoose: (parentId: number | null) => void;
};

/** Said where a category that has subcategories is placed. */
export const SUBCATEGORIES_FOLLOW = 'Ses sous-catégories la suivent.';

/** The emplacement of a category, a second view of its sheet (F3): a root, or under another one. */
export function PlacePicker({
  name,
  places,
  follows,
  parentId,
  root = 'Catégorie racine',
  onChoose,
}: Props) {
  const theme = useTheme();
  const shown = name.trim();
  return (
    <ScrollView
      testID="place-picker"
      style={{ backgroundColor: theme.colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
    >
      {follows ? (
        <ThemedText size="caption" color="textMuted">
          {SUBCATEGORIES_FOLLOW}
        </ThemedText>
      ) : null}
      <View style={{ gap: theme.spacing.xs }}>
        <FormSection title={shown === '' ? undefined : `Placer « ${shown} »`}>
          {root === null ? null : (
            <OptionRow
              label={root}
              selected={parentId === null}
              first
              onPress={() => onChoose(null)}
            />
          )}
          {places.map(({ category, parents, depth }, index) => (
            <OptionRow
              key={category.id}
              label={oneLine(category.name)}
              selected={parentId === category.id}
              first={root === null && index === 0}
              depth={depth}
              place={placeLabel(parents)}
              onPress={() => onChoose(category.id)}
            />
          ))}
        </FormSection>
      </View>
    </ScrollView>
  );
}
