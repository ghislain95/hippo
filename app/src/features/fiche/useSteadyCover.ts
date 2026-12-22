import { useState } from 'react';

import type { components } from '@/api/schema.gen';
import { coverOf, type Cover } from '@/features/covers/coverOf';

type Item = components['schemas']['Item'];

/**
 * The cover the fiche shows (RG-147): the item's, until there is a fiche to read; then the one it
 * had at that moment. A cover that a sync brings under the reader's eyes would push the text down
 * (RG-76): it waits for the next opening. `reading` tells that the copy answered for the item as it
 * is now, with a fiche.
 */
export function useSteadyCover(item: Item | null, reading: boolean): Cover | null {
  const [kept, setKept] = useState<{ cover: Cover | null } | null>(null);
  const current = item === null ? null : coverOf(item);
  if (kept === null && reading) {
    setKept({ cover: current });
  }
  return kept === null ? current : kept.cover;
}
