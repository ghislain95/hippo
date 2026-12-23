import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CATEGORY_ICONS, type CategoryIconKey } from '@/ui/categoryIcons';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { OptionRow } from './OptionRow';

type Props = {
  /** The category's own icon; null for the icon of those above, or none. */
  value: CategoryIconKey | null;
  onChange: (icon: CategoryIconKey | null) => void;
  /** A subcategory may take the icon of the nearest category above with one (RG-130). */
  withParentIcon: boolean;
  /** Nothing is chosen while the sheet is being sent. */
  disabled?: boolean;
};

/** Typed keys: `Object.keys` gives strings. */
const KEYS = Object.keys(CATEGORY_ICONS) as CategoryIconKey[];

/**
 * Every icon of the app's list in one grid (category-icons design D9), each named for VoiceOver; a
 * frame, not the colour, tells the one chosen. An icon a newer server added selects none. Its
 * symbols keep their size, as their targets do. Memoised: each letter typed in the sheet would
 * draw them all again.
 */
export const IconPicker = memo(function IconPicker({
  value,
  onChange,
  withParentIcon,
  disabled = false,
}: Props) {
  const theme = useTheme();
  return (
    <>
      {withParentIcon ? (
        <OptionRow
          label="Icône de la catégorie parente"
          selected={value === null}
          first
          disabled={disabled}
          onPress={() => onChange(null)}
        />
      ) : null}
      <View
        style={[
          styles.grid,
          {
            gap: theme.spacing.xs,
            padding: theme.spacing.sm,
            borderTopWidth: withParentIcon ? StyleSheet.hairlineWidth : 0,
            borderTopColor: theme.colors.border,
          },
        ]}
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
              style={[
                styles.target,
                {
                  width: theme.sizes.target,
                  height: theme.sizes.target,
                  borderRadius: theme.radius.control,
                  borderWidth: selected ? theme.spacing.xxs : 0,
                  borderColor: theme.colors.accent,
                },
              ]}
            >
              <Icon name={symbol} size="subheading" color={selected ? 'accent' : 'text'} fixed />
            </Pressable>
          );
        })}
      </View>
    </>
  );
});

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  target: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
