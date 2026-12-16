import type { NativeStackHeaderItemButton } from 'expo-router';

import type { IconName } from './Icon';
import type { Theme } from './theme/theme';

type Button = {
  /** What VoiceOver reads: the bar draws the icon alone. */
  label: string;
  icon: IconName;
  onPress: () => void;
};

/**
 * An icon button of a native bar, for `unstable_headerRightItems`: a `UIBarButtonItem`, not a view
 * of ours. Over a scrolled list it has to be: iOS scrolls the list to its top when the bar is
 * touched, except on the bar's own items, and `HeaderButton` is not one. Neighbours share one glass
 * capsule. Same kind of item as those of `FicheMenu` (`Stack.Toolbar`), usable in a stack's options.
 */
export function headerIcon(
  theme: Theme,
  { label, icon, onPress }: Button,
): NativeStackHeaderItemButton {
  return {
    type: 'button',
    label: '',
    accessibilityLabel: label,
    icon: { type: 'sfSymbol', name: icon },
    tintColor: theme.colors.text,
    sharesBackground: true,
    onPress,
  };
}
