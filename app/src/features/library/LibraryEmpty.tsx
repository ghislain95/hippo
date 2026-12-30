import { useRouter } from 'expo-router';

import { Button } from '@/ui/Button';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { StateMessage } from '@/ui/StateMessage';

type Props = {
  searching: boolean;
  filtering: boolean;
  /** The copy holds no item at all. */
  emptyCopy: boolean;
  /** Removes the filters and the search. */
  onClear: () => void;
};

function reasonOf(searching: boolean, filtering: boolean): string {
  if (searching && filtering) {
    return 'Aucun élément ne contient tous ces mots avec ces filtres.';
  }
  return searching
    ? 'Aucun élément ne contient tous ces mots.'
    : 'Aucun élément ne correspond à ces filtres.';
}

/** Why a list is empty, when the copy has been read (RG-01, RG-96): it enters where the rows were. */
export function LibraryEmpty(props: Props) {
  return (
    <EntranceScope>
      <Entrance>
        <Reason {...props} />
      </Entrance>
    </EntranceScope>
  );
}

function Reason({ searching, filtering, emptyCopy, onClear }: Props) {
  const router = useRouter();

  if (searching || filtering) {
    return (
      <StateMessage mascot="diving" title="Aucun résultat" text={reasonOf(searching, filtering)}>
        <Button
          label={filtering ? 'Retirer les filtres' : 'Effacer la recherche'}
          kind="secondary"
          onPress={onClear}
        />
      </StateMessage>
    );
  }
  return emptyCopy ? (
    <StateMessage
      mascot="awake"
      title="Encore rien à ranger"
      text="Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit."
    >
      <Button label="Capturer" onPress={() => router.navigate('/capture')} />
    </StateMessage>
  ) : (
    <StateMessage icon="tray" title="Rien ici" text="Aucun élément pour l'instant." />
  );
}
