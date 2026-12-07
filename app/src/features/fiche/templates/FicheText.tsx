import { useMemo } from 'react';
import { Text } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { inlineText } from './inlineText';

type Props = {
  text: string;
  size?: 'heading' | 'body' | 'callout' | 'caption';
  color?: 'text' | 'textMuted';
  weight?: 'regular' | 'semibold';
};

/**
 * A fiche text with its bold and inline code (design D10), selectable. Its pieces are spans of
 * one `ThemedText`, at its size: the text size setting applies to them too.
 */
export function FicheText({ text, size = 'body', color = 'text', weight = 'regular' }: Props) {
  const theme = useTheme();
  const pieces = useMemo(() => inlineText(text), [text]);
  return (
    <ThemedText size={size} color={color} weight={weight} selectable>
      {pieces.map((piece, index) =>
        piece.bold || piece.code ? (
          <Text
            key={index}
            style={{
              // The size of the text around it: a span follows the text size setting with it.
              fontSize: theme.textSizes[size],
              ...(piece.bold ? { fontWeight: '700' as const } : {}),
              ...(piece.code ? { fontFamily: theme.fonts.mono } : {}),
            }}
          >
            {piece.text}
          </Text>
        ) : (
          piece.text
        ),
      )}
    </ThemedText>
  );
}
