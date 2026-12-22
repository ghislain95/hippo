import { useRef } from 'react';
import { ActionSheetIOS, StyleSheet } from 'react-native';

import { tell } from '@/features/classification/dialogs';
import { useKeeping } from '@/features/offline/useKept';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { acceptsAi, keepableArticles } from './keep';
import { KeepBox } from './KeepBox';
import { KeepText } from './KeepText';
import { RowAction } from './RowAction';
import type { EditionStory, NamedArticle } from './stories';
import { choiceText, controlLabel, keepTexts, offerText } from './texts';
import { useFocusOnShown } from './useFocusOnShown';

type Props = {
  story: EditionStory;
  /** The article proposed, or chosen. */
  named: NamedArticle;
  /** « Annuler » has just brought it back. */
  focused: boolean;
  /** Called once it is drawn: the same function at each render. */
  onShown: () => void;
  /** « Garder » is pressed; false once it has failed. */
  onKeep: (keeping: boolean) => void;
  onChoose: (named: NamedArticle) => void;
};

/** « Garder » and the medium it keeps, named before the gesture (RG-125). */
export function KeepOffer({ story, named, focused, onShown, onKeep, onChoose }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { keep } = useKeeping();
  const button = useFocusOnShown(focused, onShown);
  // Not a state: a second press may come before the next drawing.
  const keeping = useRef(false);
  const articles = keepableArticles(story);
  const accepts = acceptsAi(named.article) === true;
  const label = accepts ? keepTexts.keep : keepTexts.keepLink;

  const press = async () => {
    if (keeping.current) {
      return;
    }
    keeping.current = true;
    onKeep(true);
    try {
      await keep(named.article.url);
    } catch {
      onKeep(false);
      tell({ title: keepTexts.notKept, message: keepTexts.notKeptHint });
    } finally {
      keeping.current = false;
    }
  };
  const choose = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: keepTexts.choose,
        message: keepTexts.chooseHint,
        options: [
          ...articles.map(({ article, name }) => choiceText(name, acceptsAi(article) === true)),
          keepTexts.cancel,
        ],
        cancelButtonIndex: articles.length,
      },
      (index) => {
        const chosen = articles[index];
        if (chosen !== undefined) {
          onChoose(chosen);
        }
      },
    );

  return (
    <KeepBox>
      <Pressable
        ref={button}
        accessibilityRole="button"
        accessibilityLabel={controlLabel(label, story)}
        onPress={() => void press()}
        style={({ pressed }) => [
          styles.button,
          {
            gap: theme.spacing.sm,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.md,
            borderRadius: theme.radius.control,
            borderColor: theme.colors.border,
            backgroundColor: pressed ? theme.colors.border : undefined,
          },
        ]}
      >
        <Icon name="bookmark" size="callout" color="text" />
        <ThemedText size="callout" weight="semibold" style={styles.label}>
          {label}
        </ThemedText>
      </Pressable>
      <KeepText>
        <ThemedText size="caption" color="textMuted">
          {offerText(named.name, accepts)}
        </ThemedText>
      </KeepText>
      {articles.length > 1 ? (
        <RowAction
          // On two lines beside the text, to leave it the width.
          label={large ? keepTexts.otherMedium : keepTexts.otherMedium.replace(' ', '\n')}
          accessibilityLabel={controlLabel(keepTexts.otherMedium, story)}
          onPress={choose}
        />
      ) : null}
    </KeepBox>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    maxWidth: '100%',
  },
  label: {
    flexShrink: 1,
  },
});
