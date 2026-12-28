import { View } from 'react-native';

import type { CategoryRowOfTree } from '@/features/offline/categoryTree';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { FormSection } from '@/ui/FormSection';
import { useTheme } from '@/ui/theme/useTheme';

import { oneLine, placeLabel } from '../names';

type Props = {
  /** The categories it can go under (`placeChoices`). */
  places: CategoryRowOfTree[];
  /** The one it is under now, checked; null for a root. */
  parentId: number | null;
  onChoose: (parentId: number | null) => void;
};

/**
 * The places of « Déplacer vers… » in « Organiser »: the root, then every category given, in its order
 * (category-order design D11). A touch changes the draft at once; outside it, the card of the category
 * moves it (category-card design D3).
 */
export function PlaceList({ places, parentId, onChoose }: Props) {
  const theme = useTheme();
  return (
    <View testID="places" style={{ gap: theme.spacing.lg }}>
      <FormSection>
        <ChoiceRow
          label="Tout en haut, sans parent"
          selected={parentId === null}
          onPress={() => onChoose(null)}
        />
      </FormSection>
      {places.length === 0 ? null : (
        <FormSection>
          {places.map(({ category, parents, depth }) => (
            <ChoiceRow
              key={category.id}
              label={oneLine(category.name)}
              selected={parentId === category.id}
              depth={depth}
              place={placeLabel(parents)}
              leading={
                <CategoryIcon
                  icon={category.display_icon}
                  colour={category.display_color}
                  depth={depth}
                />
              }
              onPress={() => onChoose(category.id)}
            />
          ))}
        </FormSection>
      )}
    </View>
  );
}
