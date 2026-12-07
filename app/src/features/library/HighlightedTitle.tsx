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
  muted?: boolean;
};

const MAX_LINES = 3;

/**
 * The title of a card, the searched words marked: three lines at the standard text sizes, never
 * cut at the accessibility sizes.
 */
export function HighlightedTitle({ title, q, muted = false }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const parts = useMemo(() => highlight(title, q), [title, q]);
  const color = muted ? 'textMuted' : 'text';
  return (
    <ThemedText
      weight="semibold"
      color={color}
      numberOfLines={accessibilitySize ? undefined : MAX_LINES}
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
