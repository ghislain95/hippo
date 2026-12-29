import { useMemo } from 'react';
import { Text } from 'react-native';

import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { inlineText, withEdits, type TextEdit } from './inlineText';
import { spokenPieces } from './spokenText';

type Props = {
  text: string;
  size?: 'heading' | 'subheading' | 'body' | 'callout' | 'caption';
  color?: 'text' | 'textMuted';
  weight?: 'regular' | 'semibold';
  /**
   * What is shown in another way than written, from its text without marks: in accent, or muted when
   * it is added to what is written.
   */
  editsOf?: (plain: string) => readonly TextEdit[];
};

/**
 * A fiche text with its bold and inline code (design D10), selectable. Its pieces are spans of
 * one `ThemedText`, at its size: the text size setting applies to them too.
 */
export function FicheText({
  text,
  size = 'body',
  color = 'text',
  weight = 'regular',
  editsOf,
}: Props) {
  const theme = useTheme();
  const pieces = useMemo(() => {
    const written = inlineText(text);
    const plain = written.map((piece) => piece.text).join('');
    return withEdits(written, editsOf?.(plain) ?? []);
  }, [text, editsOf]);
  // iOS reads a paragraph as one text, its spans without labels of their own.
  const label = pieces.some((piece) => piece.edited || piece.added)
    ? spokenPieces(pieces)
    : undefined;
  return (
    <ThemedText size={size} color={color} weight={weight} selectable accessibilityLabel={label}>
      {pieces.map((piece, index) =>
        piece.bold || piece.code || piece.edited || piece.added ? (
          <Text
            key={index}
            style={{
              // The size of the text around it: a span follows the text size setting with it.
              fontSize: theme.textSizes[size],
              ...(piece.edited ? { color: theme.colors.accent, fontWeight: '600' as const } : {}),
              ...(piece.added ? { color: theme.colors.textMuted, fontWeight: '400' as const } : {}),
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
