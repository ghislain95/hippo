import { Button } from '@/ui/Button';
import { StateMessage } from '@/ui/StateMessage';

import { CAPTURE_EXPLANATION } from './captureExplanation';
import { useLibraryFilters } from './LibraryFilters';

type Props = {
  searching: boolean;
  filtering: boolean;
};

function reasonOf(searching: boolean, filtering: boolean): string {
  if (searching && filtering) {
    return 'Aucun élément ne contient tous ces mots avec ces filtres.';
  }
  return searching
    ? 'Aucun élément ne contient tous ces mots.'
    : 'Aucun élément ne correspond à ces filtres.';
}

/** Why the list is empty, when the copy has been read (RG-96). */
export function LibraryEmpty({ searching, filtering }: Props) {
  const { replace } = useLibraryFilters();

  if (!searching && !filtering) {
    return <StateMessage icon="tray" title="Bibliothèque vide" text={CAPTURE_EXPLANATION} />;
  }
  return (
    <StateMessage
      icon="magnifyingglass"
      title="Aucun résultat"
      text={reasonOf(searching, filtering)}
    >
      <Button label="Retirer les filtres" kind="secondary" onPress={() => replace({})} />
    </StateMessage>
  );
}
