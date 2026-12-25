import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { ChoiceRow } from '@/ui/ChoiceRow';
import { CreationRow } from '@/ui/CreationRow';
import { FormSection } from '@/ui/FormSection';

import { filingTexts } from './filingTexts';
import { oneLine } from './names';

type Props = {
  types: readonly components['schemas']['ContentType'][];
  /** The type of the item; null when it has none. */
  selected: string | null;
  onChoose: (key: string) => void;
  title?: string;
  footnote?: string;
  /** « Nouveau type », last; not offered without it. */
  onNew?: () => void;
  /** Muted, and gives none. */
  disabled?: boolean;
};

/**
 * The types an item can be given, « Proposé » on a proposal (RG-57, RG-73): in « Ranger », alone
 * from the type of the header, and in « Corriger ».
 */
export function ContentTypeList({
  types,
  selected,
  onChoose,
  title,
  footnote,
  onNew,
  disabled,
}: Props) {
  return (
    <FormSection title={title} footnote={footnote}>
      <View testID="type-choices">
        {types.map((type) => (
          <ChoiceRow
            key={type.key}
            label={oneLine(type.name)}
            count={type.item_count}
            selected={selected === type.key}
            badge={type.status === 'proposed' ? filingTexts.proposedType : undefined}
            disabled={disabled}
            onPress={() => onChoose(type.key)}
          />
        ))}
      </View>
      {onNew === undefined ? null : (
        <CreationRow label={filingTexts.newType} first onPress={onNew} />
      )}
    </FormSection>
  );
}
