import { useState } from 'react';

import type { LibraryEntry } from '@/features/offline/queries';
import { ThreadGap } from '@/ui/art/InkThread';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { useLineFocus } from '@/ui/useLineFocus';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { ClosingRoom } from './ClosingRoom';
import { ResumeCard } from './ResumeCard';

type Props = {
  /** The item to resume; null without any. */
  entry: LibraryEntry | null;
};

/**
 * « Reprendre la lecture » (RG-101), with the thread above it: nothing at all without an item. Always
 * mounted by Aujourd'hui, so that once its card left, VoiceOver's focus goes to the one that took its
 * place; without any, iOS places it (fiche-read design D8). A card that comes later enters by itself: the
 * block does as the page is first scrolled to it.
 */
export function ResumeBlock({ entry }: Props) {
  const reducedMotion = useReducedMotion();
  // An item id holds no space.
  const { lines, leftAt } = useLineFocus(entry === null ? [] : [entry.summary.id], null);
  const [line] = lines;
  const id = entry?.summary.id ?? null;
  const [first] = useState(id);
  const [left, setLeft] = useState(false);
  if (id !== first && !left) {
    setLeft(true);
  }
  const [height, setHeight] = useState<number | null>(null);
  return (
    <>
      {entry === null ? null : (
        <>
          <ThreadGap gap="lg" />
          <ElasticReveal
            testID="today-resume"
            onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          >
            {/* Keyed: neither a swipe nor a fiche that goes back is for the card of another item. */}
            <EntranceScope key={id} plays={left}>
              <Entrance>
                <ResumeCard
                  ref={line}
                  entry={entry}
                  reducedMotion={reducedMotion}
                  onLeft={leftAt[0]}
                />
              </Entrance>
            </EntranceScope>
          </ElasticReveal>
        </>
      )}
      <ClosingRoom there={entry !== null} height={height} />
    </>
  );
}
