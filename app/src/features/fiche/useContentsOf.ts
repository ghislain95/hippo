import { useMemo } from 'react';

import type { FicheEntry } from '@/features/offline/queries';

import { contentsOf, type Contents } from './contents';
import { useLinksOf } from './useLinkRemoval';
import { useRequestsOf } from './useRequests';
import { useSupplementOf } from './useSupplementRemoval';

/**
 * What the « Sommaire » of an entry lists, seen from its fiche as from its sheet: only what the fiche
 * shows, so nothing that was just removed. The same object until one of them changes; null without an
 * entry.
 */
export function useContentsOf(entry: FicheEntry | null): Contents | null {
  const item = entry?.item ?? null;
  const requests = useRequestsOf(entry);
  const search = requests.web !== null;
  const comparison = requests.compare !== null;
  const web = useSupplementOf(entry) !== null;
  const linked = useLinksOf(entry).length > 0;
  return useMemo(
    () => (item === null ? null : contentsOf(item, { search, comparison, web, linked })),
    [item, search, comparison, web, linked],
  );
}
