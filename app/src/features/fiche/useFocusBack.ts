import { useCallback, useEffect, useRef } from 'react';

import { focusLater } from '@/ui/useFocusWhen';

import type { Anchors } from './Anchor';
import { spokenKeyOf, type Passages } from './editing/passagesContext';
import type { Lift } from './editing/useLift';

/**
 * Once the layer has left, VoiceOver is on what was lifted, on the line it left behind, or on what is read
 * beside what is gone. The same when it was taken away without being lifted, from the actions of VoiceOver.
 */
export function useFocusBack(
  { lifted }: Lift,
  anchors: Anchors,
  { near, moved }: Pick<Passages, 'near' | 'moved'>,
): void {
  const key = lifted?.key ?? null;
  const viewOf = useCallback(
    (id: string) => anchors.titleOf(spokenKeyOf(id)) ?? anchors.titleOf(id),
    [anchors],
  );
  const last = useRef<string | null>(null);
  useEffect(() => {
    const back = last.current;
    last.current = key;
    if (key === null && back !== null) {
      return focusLater(() => viewOf(back) ?? viewOf(near.get(back) ?? ''));
    }
  }, [key, near, viewOf]);
  useEffect(
    () =>
      moved.subscribe(() => {
        const move = moved.get();
        const beside = move?.done === 'removed' ? near.get(move.id) : undefined;
        if (key === null && beside !== undefined) {
          focusLater(() => viewOf(beside));
        }
      }),
    [key, moved, near, viewOf],
  );
}
