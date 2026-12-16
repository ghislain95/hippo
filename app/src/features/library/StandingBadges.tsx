import { Badge } from '@/ui/Badge';

import type { Standing } from './itemText';

/** Where an item stands (RG-12, RG-13, RG-36): the same badges on a card and on a row. */
export function StandingBadges({ standing }: { standing: Standing }) {
  return (
    <>
      {standing.pending ? <Badge label="En attente" color="warning" icon="clock" /> : null}
      {standing.failed ? <Badge label="Échec" color="danger" /> : null}
      {standing.unsorted ? <Badge label="À trier" color="textMuted" dashed /> : null}
    </>
  );
}
