import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { CATEGORY_ICONS, type CategoryIconKey } from '@/ui/categoryIcons';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { ChoiceGrid, useCellWidth } from './card/ChoiceGrid';
import { cardTexts } from './card/cardTexts';
import { ChosenLayer } from './ChosenLayer';

type Props = {
  /** The category's own icon; null for the icon of the one above, or none. */
  value: CategoryIconKey | null;
  onChange: (icon: CategoryIconKey | null) => void;
  /** The one directly above, whose icon a subcategory may take (RG-130); null for a root. */
  parentName: string | null;
  /** Nothing is chosen while the card is being sent. */
  disabled: boolean;
};

const COLUMNS = 6;

/** Typed keys: `Object.keys` gives strings. */
const KEYS = Object.keys(CATEGORY_ICONS) as CategoryIconKey[];

/**
 * Every icon of the app's list in one grid (category-icons design D9), each named for VoiceOver; a
 * frame filled with ink tells the one chosen. An icon a newer server added selects none. Its symbols
 * keep their size, as their targets do. Memoised: each letter typed in the card would draw them all
 * again.
 */
export const IconPicker = memo(function IconPicker({
  value,
  onChange,
  parentName,
  disabled,
}: Props) {
  const { colors, onAction, radius, sizes } = useTheme();
  const width = useCellWidth(COLUMNS);
  return (
    <ChoiceGrid
      title={cardTexts.iconTitle}
      parentName={parentName}
      follows={value === null}
      onFollow={() => onChange(null)}
      disabled={disabled}
    >
      {KEYS.map((key) => {
        const { name, symbol } = CATEGORY_ICONS[key];
        const selected = value === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(key)}
            style={({ pressed }) => [
              styles.target,
              {
                width,
                height: sizes.subshelf,
                borderRadius: radius.control,
                backgroundColor: pressed && !selected ? colors.border : colors.surface,
              },
            ]}
          >
            <ChosenLayer
              chosen={selected}
              style={{ borderRadius: radius.control, backgroundColor: colors.action }}
            />
            <Icon
              name={symbol}
              size="subheading"
              tintColor={selected ? onAction : colors.text}
              fixed
            />
          </Pressable>
        );
      })}
    </ChoiceGrid>
  );
});

const styles = StyleSheet.create({
  target: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
