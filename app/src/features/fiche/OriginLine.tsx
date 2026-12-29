import { StyleSheet } from 'react-native';

import type { components } from '@/api/schema.gen';
import { shownFiche } from '@/features/offline/passages';
import { Icon } from '@/ui/Icon';
import { Entrance } from '@/ui/motion/Entrance';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { countPassages } from './editing/passageRows';
import { OpenFailure, useOpenOriginal } from './OpenOriginal';
import { originOf } from './origin';
import { originalTexts, plainSpaces, writtenByAi } from './texts';

type Item = components['schemas']['Item'];

/**
 * « Écrit par l'IA d'après l'article », under the header of a fiche (RG-145): what the AI read, then
 * how many passages are the user's. For a link it opens the original, one touch away from the top (RG-45). Nothing without a fiche.
 */
export function OriginLine({ item }: { item: Item }) {
  const theme = useTheme();
  const { open, failed } = useOpenOriginal(item.url);
  const origin = originOf(item);
  if (origin === null) {
    return null;
  }
  const text = writtenByAi(origin, countPassages(shownFiche(item)).mine);
  return (
    <Entrance testID="fiche-origin" style={{ gap: theme.spacing.xs }}>
      {open === null ? (
        <ThemedText size="callout" color="textMuted" accessibilityLabel={plainSpaces(text)}>
          {text}
        </ThemedText>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={plainSpaces(text)}
          accessibilityHint={originalTexts.hint}
          onPress={open}
          style={({ pressed }) => [
            styles.line,
            {
              gap: theme.spacing.xs,
              minHeight: theme.sizes.target,
              borderRadius: theme.radius.control,
              backgroundColor: pressed ? theme.colors.border : 'transparent',
            },
          ]}
        >
          <ThemedText size="callout" color="textMuted" style={styles.text}>
            {text}
          </ThemedText>
          <Icon name="arrow.up.right" />
        </Pressable>
      )}
      {failed ? <OpenFailure /> : null}
    </Entrance>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexDirection: 'row',
    maxWidth: '100%',
  },
  text: {
    flexShrink: 1,
  },
});
