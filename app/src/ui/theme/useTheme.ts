import { useColorScheme } from 'react-native';

import { themeFor, type Theme } from './theme';
import { useThemeChoice } from './themeChoice';

/**
 * The theme of the app: the one forced in Réglages, else the one of the iOS appearance (light when
 * iOS reports none). Both hooks are always called (settings design D1).
 */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const { choice } = useThemeChoice();
  return themeFor(choice === 'auto' ? scheme : choice);
}
