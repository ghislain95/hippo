import type {
  NativeStackHeaderItemButton,
  NativeStackHeaderItemMenu,
  NativeStackHeaderItemMenuAction,
} from 'expo-router';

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

type MenuLine = Omit<MenuAction, 'icon'> & { icon?: IconName };

/** Lines behind one, which opens on them. */
type MenuGroup = { key: string; title: string; actions: MenuLine[] };

type Menu = {
  /** What VoiceOver reads. */
  label: string;
  /** « ⋯ » by default. */
  icon?: IconName;
  colour?: string;
  /** Written above its lines. */
  title?: string;
  actions: (MenuLine | MenuGroup)[];
};

/** The menu of a native bar, the same kind of item. */
export function headerMenu(
  theme: Theme,
  { label, icon = 'ellipsis', colour = theme.colors.text, title, actions }: Menu,
): NativeStackHeaderItemMenu {
  return {
    type: 'menu',
    label: '',
    accessibilityLabel: label,
    icon: { type: 'sfSymbol', name: icon },
    tintColor: colour,
    sharesBackground: true,
    menu: {
      title,
      items: actions.map((line) =>
        'actions' in line
          ? { type: 'submenu', label: line.title, items: line.actions.map(menuAction) }
          : menuAction(line),
      ),
    },
  };
}

type Place = {
  /** What the bar writes: « 3 sur 9 ». */
  text: string;
  /** What VoiceOver reads. */
  label: string;
  actions: MenuLine[];
};

/** Where one is among others, written in a native bar; touched, it opens what leads to them. */
export function headerPlace(
  theme: Theme,
  { text, label, actions }: Place,
): NativeStackHeaderItemMenu {
  return {
    type: 'menu',
    label: text,
    accessibilityLabel: label,
    tintColor: theme.colors.text,
    sharesBackground: true,
    menu: { items: actions.map(menuAction) },
  };
}

function menuAction({
  title,
  icon,
  destructive,
  disabled,
  onPress,
}: MenuLine): NativeStackHeaderItemMenuAction {
  return {
    type: 'action',
    label: title,
    icon: icon && { type: 'sfSymbol', name: icon },
    destructive,
    disabled,
    onPress,
  };
}
