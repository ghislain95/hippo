import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from 'expo-router';

import tokens from './tokens.json';

/** The appearance iOS reports; null when it reports none. */
export type ColorScheme = 'light' | 'dark' | null | undefined;

export type ThemeColors = typeof tokens.colors.light;
export type ColorName = keyof ThemeColors;
export type TextSize = keyof typeof tokens.textSizes;

/** The app's theme: one token file shared with the share extension (design D10). */
export type Theme = {
  scheme: 'light' | 'dark';
  colors: ThemeColors;
  /** The colour of a text drawn on the accent: the lightest token in light, the darkest in dark. */
  onAccent: string;
  spacing: typeof tokens.spacing;
  radius: typeof tokens.radius;
  sizes: typeof tokens.sizes;
  textSizes: typeof tokens.textSizes;
  /** Font families: iOS's own text font, and a monospace one for code (item-fiche design D10). */
  fonts: { mono: string };
};

/** A monospace family every iOS version ships. */
const MONO = 'Menlo';

function buildTheme(scheme: 'light' | 'dark'): Theme {
  return {
    scheme,
    colors: tokens.colors[scheme],
    onAccent: scheme === 'dark' ? tokens.colors.dark.background : tokens.colors.light.surface,
    spacing: tokens.spacing,
    radius: tokens.radius,
    sizes: tokens.sizes,
    textSizes: tokens.textSizes,
    fonts: { mono: MONO },
  };
}

const themes = { light: buildTheme('light'), dark: buildTheme('dark') };

/** The theme for an appearance: dark when iOS reports dark, light otherwise or with none. */
export function themeFor(colorScheme: ColorScheme): Theme {
  return colorScheme === 'dark' ? themes.dark : themes.light;
}

/** The navigation theme (bars, screen background) built from the same tokens. */
export function navigationThemeFor(theme: Theme): NavigationTheme {
  const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.colors.accent,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.text,
      border: theme.colors.border,
      notification: theme.colors.danger,
    },
  };
}
