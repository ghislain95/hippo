import type { FicheEntry } from '@/features/offline/queries';
import { useTheme } from '@/ui/theme/useTheme';

import { AddedBlock, RemoveFoot } from './AddedBlock';
import { WEB } from './contents';
import { FoldedPart } from './FoldedPart';
import { FoundSentences } from './FoundSentences';
import { webTexts } from './texts';
import { useRemovalSaid } from './useRemoval';
import { useSupplementOf, useSupplementRemoval } from './useSupplementRemoval';

type Props = {
  entry: FicheEntry;
  /** The sync state is « offline »: the sentences are read, a site still opens, « Retirer » waits. */
  offline: boolean;
};

/**
 * « Trouvé sur le web » (RG-143, RG-145, web-supplement design D13): what the AI found about the item
 * after its analysis, each sentence with the sites it comes from, which open their page. Nothing
 * without it: neither a waiting state nor a failure. It is removed whole.
 */
export function WebSupplement({ entry, offline }: Props) {
  const { id } = entry.item;
  const supplement = useSupplementOf(entry);
  const { pending, busy, remove } = useSupplementRemoval();
  const leaving = useRemovalSaid(supplement === null ? 0 : 1, webTexts.removed);
  const { spacing } = useTheme();
  return (
    <FoldedPart open={supplement !== null} gap={spacing.lg}>
      {supplement === null ? null : (
        <AddedBlock id={WEB} heading={webTexts.heading} origin={supplement.origin}>
          <FoundSentences sentences={supplement.sentences} />
          <RemoveFoot
            label={webTexts.removeLabel}
            offline={offline}
            busy={busy}
            pending={pending !== null}
            onPress={() => remove(id, leaving)}
          />
        </AddedBlock>
      )}
    </FoldedPart>
  );
}
