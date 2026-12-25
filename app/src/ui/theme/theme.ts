import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from 'expo-router';

import tokens from './tokens.json';

/** The appearance iOS reports; null when it reports none. */
export type ColorScheme = 'light' | 'dark' | null | undefined;

export type ThemeColors = typeof tokens.colors.light;
export type ColorName = keyof ThemeColors;
/** What a text may be written in: not a fill, nor `signal`, which only marks. */
export type TextColorName = Exclude<ColorName, 'soft' | 'action' | 'signal'>;
export type TextSize = keyof typeof tokens.textSizes;
export type TitleSize = keyof typeof tokens.titleSizes;

/** How high a surface stands above the page, from the lowest (`ui/relief`). */
export const SHADOW_LEVELS = ['row', 'card', 'held'] as const;
export type ShadowLevel = (typeof SHADOW_LEVELS)[number];
/** What a surface casts under a light straight above it, in points. */
export type Shadow = { y: number; blur: number; spread: number; color: string };

/** The app's theme: one token file shared with the share extension (design D10). */
export type Theme = {
  scheme: 'light' | 'dark';
  colors: ThemeColors;
  /** Beside `colors`, which the share extension and the widget take whole: they draw none. */
  shadows: Record<ShadowLevel, Shadow>;
  /** The colour of a text drawn on the accent: the lightest token in light, the darkest in dark. */
  onAccent: string;
  /** The colour of a text drawn on `action`: the page's. */
  onAction: string;
  spacing: typeof tokens.spacing;
  radius: typeof tokens.radius;
  sizes: typeof tokens.sizes;
  textSizes: typeof tokens.textSizes;
  /** The sizes of what is in the title font: a third more than a text of the same rank. */
  titleSizes: typeof tokens.titleSizes;
  /**
   * Font families, beside iOS's own: a monospace one for code (item-fiche design D10), and the one
   * of the titles, embedded by `app.config.ts` (art-direction design D5).
   */
  fonts: { mono: string; title: string };
};

/** A monospace family every iOS version ships. */
const MONO = 'Menlo';

function buildTheme(scheme: 'light' | 'dark'): Theme {
  return {
    scheme,
    colors: tokens.colors[scheme],
    shadows: tokens.shadows[scheme],
    onAccent: scheme === 'dark' ? tokens.colors.dark.background : tokens.colors.light.surface,
    onAction: tokens.colors[scheme].background,
    spacing: tokens.spacing,
    radius: tokens.radius,
    sizes: tokens.sizes,
    textSizes: tokens.textSizes,
    titleSizes: tokens.titleSizes,
    fonts: { mono: MONO, title: tokens.fonts.title },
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
