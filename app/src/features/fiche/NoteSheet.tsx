import type { Href } from 'expo-router';

import { StarterRow } from '@/features/capture/StarterRow';
import { useStarter } from '@/features/capture/useStarter';
import { shownFiche } from '@/features/offline/passages';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { ThemedText } from '@/ui/ThemedText';

import { countPassages } from './editing/passageRows';
import { ItemTextSheet } from './ItemTextSheet';
import { noteOutlookOf, noteOutlookText } from './noteOutlook';
import { noteTexts } from './texts';
import { useFicheActions } from './useFicheActions';
import { useItemText } from './useItemText';

/** The route of the sheet « Ma note » of an item: a formSheet above the tabs. */
export function noteHref(itemId: string): Href {
  return { pathname: '/note/[id]', params: { id: itemId } };
}

/** Nothing is deleted from this sheet. */
const nothing = () => undefined;

/**
 * « Ma note » (RG-03, capture-note design D21): the capture note of an item, with its starters
 * where the AI may read it (RG-12, RG-125), a blank one clearing it; or the text of a note, never
 * blank (RG-02).
 * It says what becomes of the note, or, once a changed one is kept, a new analysis is offered; none
 * starts alone (RG-63).
 */
export function NoteSheet({ itemId }: { itemId: string }) {
  const writes = useItemWrites();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const { offerAnalysis } = useFicheActions(itemId, nothing);
  const sheet = useItemText(itemId, {
    textOf: ({ user_note }) => user_note,
    keep: async (change) => {
      // Before the note is written: a server that refuses it stops the analysis chosen meanwhile.
      const offer = offerAnalysis(item === null ? 0 : countPassages(shownFiche(item)).down);
      await writes.setUserNote(itemId, change);
      const changed = change.text.trim() !== change.from.trim();
      return changed && outlook === 'offered' ? offer : undefined;
    },
  });
  const { field, begin } = useStarter(sheet.text, sheet.setText);
  const { item } = sheet;
  const outlook = item === null ? null : noteOutlookOf(item, { offline });
  const said = outlook === null ? null : noteOutlookText(outlook);
  // Kept as a link, no AI reads it either (RG-125).
  const starters = item !== null && item.kind !== 'note' && !item.is_private && !item.link_only;
  return (
    <ItemTextSheet
      title={noteTexts.sheet}
      sheet={sheet}
      refused={item?.kind === 'note' && sheet.text.trim() === ''}
      field={field}
      still={starters}
    >
      {starters ? <StarterRow disabled={sheet.keeping} onBegin={begin} /> : null}
      {said === null ? null : (
        <ThemedText size="caption" color="textMuted">
          {said}
        </ThemedText>
      )}
    </ItemTextSheet>
  );
}
