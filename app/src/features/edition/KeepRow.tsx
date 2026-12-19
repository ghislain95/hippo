import { useCallback, useState } from 'react';

import { proposedArticle, type Kept } from './keep';
import { KeepOffer } from './KeepOffer';
import { KeptLine } from './KeptLine';
import type { EditionStory, NamedArticle } from './stories';

type Props = {
  story: EditionStory;
  /** The article of the event that is in the library, or about to be. */
  kept: Kept | null;
};

/**
 * On the screen of an event, under its text (RG-125): « Garder », or what became of it. What is
 * kept is read from the copy and the queue; only the medium chosen and the last gesture are the
 * row's own.
 */
export function KeepRow({ story, kept }: Props) {
  const [chosen, setChosen] = useState<NamedArticle | null>(null);
  // What takes the place of the control just pressed takes the focus of VoiceOver, and nothing
  // else: an item may also come or go by a sync. Each ends the gesture once it is shown.
  const [gesture, setGesture] = useState<'keep' | 'undo' | null>(null);
  const onShown = useCallback(() => setGesture(null), []);

  if (kept !== null) {
    return (
      <KeptLine
        story={story}
        kept={kept}
        focused={gesture === 'keep'}
        onShown={onShown}
        onUndo={(undoing) => setGesture(undoing ? 'undo' : null)}
      />
    );
  }
  const named = chosen ?? proposedArticle(story);
  return named === null ? null : (
    <KeepOffer
      story={story}
      named={named}
      focused={gesture === 'undo'}
      onShown={onShown}
      onKeep={(keeping) => setGesture(keeping ? 'keep' : null)}
      onChoose={setChosen}
    />
  );
}
