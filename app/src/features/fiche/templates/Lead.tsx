import { View } from 'react-native';

import { Entrance } from '@/ui/motion/Entrance';
import { InkFall } from '@/ui/motion/InkFall';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheProse, useHasProse } from './FicheProse';
import { plainText } from './inlineText';
import { useRows } from './rows';

/** The longest essential in larger text: beyond, it is read as the text it is. */
const LARGE_UP_TO = 240;

type Props = {
  /** « TL;DR », « Astuce », « L'idée »; none for the summary of an ordinary fiche. */
  title?: string;
  /** Its path in the fiche. */
  at: string;
  text: string;
};

/**
 * The essential of a fiche, which opens it: a small accent title, then its text, larger and whole. It
 * arrives after the header, and takes its ink from its first line to its last. Once its user
 * removed it, the line that puts it back stands under its title (RG-164).
 */
export function Lead({ title, at, text }: Props) {
  const theme = useTheme();
  const lengths = useRows(at, [text]).map((row) => plainText(row.text).length);
  if (!useHasProse()(at, text)) {
    return null;
  }
  return (
    <Entrance testID="fiche-lead" order={1} style={{ gap: theme.spacing.xs }}>
      {title === undefined ? null : (
        <ThemedText size="caption" weight="bold" color="accent" accessibilityRole="header">
          {title}
        </ThemedText>
      )}
      <View>
        <FicheProse
          at={at}
          text={text}
          size={Math.max(...lengths) <= LARGE_UP_TO ? 'subheading' : 'body'}
        />
        <InkFall />
      </View>
    </Entrance>
  );
}
