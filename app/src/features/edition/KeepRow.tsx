import { FoldRows } from '@/ui/motion/FoldRows';
import { useTheme } from '@/ui/theme/useTheme';

import { proposedArticle, type Kept } from './keep';
import { KeepOffer } from './KeepOffer';
import { KeptLine } from './KeptLine';
import type { EditionStory, NamedArticle } from './stories';

type Props = {
  story: EditionStory;
  /** The article of the event that is in the library, or about to be. */
  kept: Kept | null;
  /** The medium chosen in « Autre média »; null for the one proposed. */
  chosen: NamedArticle | null;
  onChoose: (named: NamedArticle) => void;
};

/**
 * On the card of an event, under its text (RG-125, news-cards design D7): the medium « Garder » would
 * keep, or what became of it: one folds as the other unfolds. « Garder » itself, and what undoes it, are
 * in the bar. A child of the column of the card, whose gap it takes.
 */
export function KeepRow({ story, kept, chosen, onChoose }: Props) {
  const theme = useTheme();
  const named = chosen ?? proposedArticle(story);
  return (
    <FoldRows gap={theme.spacing.lg}>
      {kept !== null ? (
        <KeptLine key="kept" story={story} kept={kept} />
      ) : named === null ? null : (
        <KeepOffer key="offer" story={story} named={named} onChoose={onChoose} />
      )}
    </FoldRows>
  );
}
