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
 * keep, or what became of it. « Garder » itself, and what undoes it, are in the bar.
 */
export function KeepRow({ story, kept, chosen, onChoose }: Props) {
  if (kept !== null) {
    return <KeptLine story={story} kept={kept} />;
  }
  const named = chosen ?? proposedArticle(story);
  return named === null ? null : <KeepOffer story={story} named={named} onChoose={onChoose} />;
}
