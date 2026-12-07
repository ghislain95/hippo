import { Stack } from 'expo-router';

import { useTheme } from '@/ui/theme/useTheme';

import type { FicheAction } from './menu';
import { menuTexts } from './texts';

export type FicheMenuProps = {
  /** The pin button of the bar: its title says what pressing it does. */
  pin: { title: string; pinned: boolean; onPress: () => void };
  /** The actions of « ⋯ », in order (`ficheActions`), each with its handler. */
  actions: (FicheAction & { onPress: () => void })[];
};

/**
 * The fiche's buttons in the native bar (item-fiche design D13): the pin, and the « ⋯ » menu.
 * The only user of `Stack.Toolbar`; it decides nothing. Jest draws no native header item:
 * `renderApp` replaces it by plain buttons.
 */
export function FicheMenu({ pin, actions }: FicheMenuProps) {
  const theme = useTheme();
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button
        icon={pin.pinned ? 'pin.fill' : 'pin'}
        accessibilityLabel={pin.title}
        tintColor={pin.pinned ? theme.colors.accent : undefined}
        onPress={pin.onPress}
      />
      <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel={menuTexts.more}>
        {actions.map((action) => (
          <Stack.Toolbar.MenuAction
            key={action.key}
            icon={action.icon}
            subtitle={action.subtitle ?? undefined}
            destructive={action.destructive}
            disabled={action.disabled}
            onPress={action.onPress}
          >
            {action.title}
          </Stack.Toolbar.MenuAction>
        ))}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}
