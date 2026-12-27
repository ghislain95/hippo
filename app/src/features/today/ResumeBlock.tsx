import type { LibraryEntry } from '@/features/offline/queries';
import { ThreadGap } from '@/ui/art/InkThread';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { useLineFocus } from '@/ui/useLineFocus';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ResumeCard } from './ResumeCard';

type Props = {
  /** The item to resume; null without any. */
  entry: LibraryEntry | null;
};

/**
 * « Reprendre la lecture » (RG-101), with the thread above it: nothing at all without an item. Always
 * mounted by Aujourd'hui, so that once its card left, VoiceOver's focus goes to the one that took its
 * place; without any, iOS places it (fiche-read design D8).
 */
export function ResumeBlock({ entry }: Props) {
  const reducedMotion = useReducedMotion();
  // An item id holds no space.
  const { lines, leftAt } = useLineFocus(entry === null ? [] : [entry.summary.id], null);
  const [line] = lines;
  return entry === null ? null : (
    <>
      <ThreadGap gap="lg" />
      <ElasticReveal testID="today-resume">
        {/* Keyed: neither a swipe nor a fiche that goes back is for the card of another item. */}
        <ResumeCard
          key={entry.summary.id}
          ref={line}
          entry={entry}
          reducedMotion={reducedMotion}
          onLeft={leftAt[0]}
        />
      </ElasticReveal>
    </>
  );
}
