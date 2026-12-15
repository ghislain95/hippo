import { ScrollView, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { oneLine } from './names';
import { OptionRow } from './OptionRow';

type Category = components['schemas']['Category'];

type Props = {
  /** The name typed, for « Placer « … » ». */
  name: string;
  /** The roots it can go under (`placeChoices`). */
  roots: Category[];
  parentId: number | null;
  onChoose: (parentId: number | null) => void;
};

export const FIXED_ROOT =
  'Une catégorie qui a des sous-catégories reste une racine (deux niveaux au plus).';

/** The emplacement of a category, a second view of its sheet (F3): a root, or under a root. */
export function PlacePicker({ name, roots, parentId, onChoose }: Props) {
  const theme = useTheme();
  const shown = name.trim();
  return (
    <ScrollView
      testID="place-picker"
      style={{ backgroundColor: theme.colors.background }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
    >
      <ThemedText size="caption" color="textMuted">
        {FIXED_ROOT}
      </ThemedText>
      <View style={{ gap: theme.spacing.xs }}>
        <FormSection title={shown === '' ? undefined : `Placer « ${shown} »`}>
          <OptionRow
            label="Catégorie racine"
            selected={parentId === null}
            first
            onPress={() => onChoose(null)}
          />
          {roots.map((root) => (
            <OptionRow
              key={root.id}
              label={oneLine(root.name)}
              selected={parentId === root.id}
              onPress={() => onChoose(root.id)}
            />
          ))}
        </FormSection>
      </View>
    </ScrollView>
  );
}
