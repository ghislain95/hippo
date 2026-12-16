import { useMemo } from 'react';

import { tint } from '@/ui/colour';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { highlight } from './highlight';

type Props = {
  title: string;
  /** The search whose words are marked. */
  q: string;
  /** The most lines it takes at the standard text sizes: three on a card, two on a row. */
  lines: number;
  muted?: boolean;
};

/** The title of an item, the searched words marked: never cut at the accessibility sizes. */
export function HighlightedTitle({ title, q, lines, muted = false }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const parts = useMemo(() => highlight(title, q), [title, q]);
  const color = muted ? 'textMuted' : 'text';
  return (
    <ThemedText
      weight="semibold"
      color={color}
      numberOfLines={accessibilitySize ? undefined : lines}
    >
      {parts.map((part, index) =>
        part.marked ? (
          <ThemedText
            key={index}
            weight="bold"
            color={color}
            style={{ backgroundColor: tint(theme.colors.accent, theme.colors.surface) }}
          >
            {part.text}
          </ThemedText>
        ) : (
          part.text
        ),
      )}
    </ThemedText>
  );
}
