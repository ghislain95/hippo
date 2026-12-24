import type { NativeStackHeaderItemButton, NativeStackHeaderItemMenu } from 'expo-router';

import type { MenuAction } from './ContextMenu';
import type { IconName } from './Icon';
import type { Theme } from './theme/theme';

type Button = {
  /** What VoiceOver reads: the bar draws the icon alone. */
  label: string;
  icon: IconName;
  onPress: () => void;
  /** The theme's text, unless what is under the bar is not the page. */
  colour?: string;
};

/**
 * An icon button of a native bar, for `unstable_headerRightItems`: a `UIBarButtonItem`, not a view
 * of ours. Over a scrolled list it has to be: iOS scrolls the list to its top when the bar is
 * touched, except on the bar's own items, and `HeaderButton` is not one. Neighbours share one glass
 * capsule. Same kind of item as those of `FicheMenu` (`Stack.Toolbar`), usable in a stack's options.
 */
export function headerIcon(
  theme: Theme,
  { label, icon, onPress, colour = theme.colors.text }: Button,
): NativeStackHeaderItemButton {
  return {
    type: 'button',
    label: '',
    accessibilityLabel: label,
    icon: { type: 'sfSymbol', name: icon },
    tintColor: colour,
    sharesBackground: true,
    onPress,
  };
}

/** The « ⋯ » menu of a native bar, the same kind of item. */
export function headerMenu(
  theme: Theme,
  { label, actions }: { label: string; actions: MenuAction[] },
): NativeStackHeaderItemMenu {
  return {
    type: 'menu',
    label: '',
    accessibilityLabel: label,
    icon: { type: 'sfSymbol', name: 'ellipsis' },
    tintColor: theme.colors.text,
    sharesBackground: true,
    menu: {
      items: actions.map(({ title, icon, destructive, disabled, onPress }) => ({
        type: 'action',
        label: title,
        icon: { type: 'sfSymbol', name: icon },
        destructive,
        disabled,
        onPress,
      })),
    },
  };
}
