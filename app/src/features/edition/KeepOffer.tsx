import { ActionSheetIOS } from 'react-native';

import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';

import { acceptsAi, keepableArticles } from './keep';
import { KeepBox } from './KeepBox';
import { KeepText } from './KeepText';
import { RowAction } from './RowAction';
import type { EditionStory, NamedArticle } from './stories';
import { choiceText, controlLabel, keepTexts, offerText } from './texts';

type Props = {
  story: EditionStory;
  /** The article proposed, or chosen. */
  named: NamedArticle;
  onChoose: (named: NamedArticle) => void;
};

/** The medium that « Garder » keeps, named before the gesture (RG-125), and the choice of another. */
export function KeepOffer({ story, named, onChoose }: Props) {
  const large = useAccessibilityTextSize();
  const articles = keepableArticles(story);
  const detail = offerText(named.name, acceptsAi(named.article) === true);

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
    <KeepBox order={2}>
      <KeepText label={`${keepTexts.toKeep}, ${detail}`}>
        <ThemedText size="callout" weight="semibold">
          {keepTexts.toKeep}
        </ThemedText>
        <ThemedText size="caption" color="textMuted">
          {detail}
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
