import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Badge } from '@/ui/Badge';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { languageBadge } from './texts';

export type RowContent = {
  name: string;
  /** A language code: « EN » beside the name, nothing for French. */
  language?: string | null;
  /** Under the name. */
  caption?: string | null;
  /** The most lines of the caption, for the words of a topic; a name is never cut. */
  captionLines?: number;
  /** Under the caption: what is not usual, in words. */
  state?: string | null;
  /** The state needs a look: in the warning colour too. */
  alert?: boolean;
  disabled?: boolean;
};

type Props = RowContent & {
  minHeight?: number;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** The texts of a row: a name whole, what is told of it under it. */
export function RowTexts({
  name,
  language = null,
  caption = null,
  captionLines,
  state = null,
  alert = false,
  disabled = false,
  minHeight = 0,
  onLayout,
}: Props) {
  const theme = useTheme();
  const badge = languageBadge(language);
  return (
    <View
      testID="news-row-texts"
      onLayout={onLayout}
      style={[styles.texts, { gap: theme.spacing.xxs, minHeight }]}
    >
      <View style={[styles.name, { columnGap: theme.spacing.sm }]}>
        <ThemedText
          testID="news-name"
          color={disabled ? 'textMuted' : 'text'}
          style={styles.shrink}
        >
          {name}
        </ThemedText>
        {badge === null ? null : <Badge label={badge} color="textMuted" />}
      </View>
      {caption === null ? null : (
        <ThemedText size="caption" color="textMuted" numberOfLines={captionLines}>
          {caption}
        </ThemedText>
      )}
      <Fold open={state !== null} gap={theme.spacing.xxs}>
        {state === null ? null : (
          <ThemedText size="caption" color={alert ? 'warning' : 'textMuted'}>
            {state}
          </ThemedText>
        )}
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  texts: {
    flexGrow: 1,
    flexShrink: 1,
  },
  name: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  shrink: {
    flexShrink: 1,
  },
});
