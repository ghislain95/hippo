import { StyleSheet, View } from 'react-native';

import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill } from '@/ui/colour';
import { Icon, type IconName } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { ActionSign } from './ActionSign';

type Props = {
  icon: IconName;
  colour: (typeof CATEGORY_PALETTE)[number]['name'];
  /** What the row does is running: the sign of a wait takes the place of the icon. */
  busy?: boolean;
};

/**
 * The icon of a row of Réglages, on a plate of its colour (bare-screens design D5): silent. Neither grows
 * with the text size.
 */
export function SettingsIcon({ icon, colour, busy = false }: Props) {
  const { radius, sizes } = useTheme();
  const { fill, on } = categoryFill(CATEGORY_PALETTE.find(({ name }) => name === colour)?.stored);
  return (
    <View
      testID="settings-icon"
      style={[
        styles.plate,
        { height: sizes.chip, borderRadius: radius.control, backgroundColor: fill },
      ]}
    >
      <ActionSign icon={icon} busy={busy} colour={on} width={sizes.chip} fixed />
    </View>
  );
}

/** The icon of a row that another one unfolded: bare, in the column of the plates. */
export function UnfoldedIcon({ icon }: Pick<Props, 'icon'>) {
  const { sizes } = useTheme();
  return (
    <View style={[styles.bare, { width: sizes.chip }]}>
      <Icon name={icon} size="body" fixed />
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    justifyContent: 'center',
  },
  bare: {
    alignItems: 'center',
  },
});
