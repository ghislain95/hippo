import { useHeaderHeight } from 'expo-router/react-navigation';
import type { RefObject } from 'react';
import { StyleSheet, View, type TextInstance, type ViewInstance } from 'react-native';

import { useListAround } from '@/features/library/followedList';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';

import { LineButton } from './LineButton';

type Props = {
  /** « Catégories », above all that is folded. */
  heading: RefObject<ViewInstance | null>;
  /** Its title, which has VoiceOver's focus then: the button leaves with what it folds. */
  title: RefObject<TextInstance | null>;
  onFold: () => void;
};

/**
 * « Tout replier », right under the categories (category-card design D9). What is above it shrinks when it
 * is pressed: the heading comes back under the bar when it had left the window, at once, as the rows go;
 * otherwise nothing scrolls. Alone to follow the height of the bar, which changes as its title folds.
 */
export function FoldAll({ heading, title, onFold }: Props) {
  const { spacing } = useTheme();
  const barHeight = useHeaderHeight();
  const { scrollBy } = useListAround();
  const fold = () => {
    const top = heading.current?.getBoundingClientRect().y;
    if (top !== undefined && top < barHeight) {
      scrollBy(top - barHeight - spacing.sm);
    }
    onFold();
    focusLater(() => title.current);
  };
  return (
    <View style={styles.line}>
      <LineButton label="Tout replier" onPress={fold} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'center',
  },
});
