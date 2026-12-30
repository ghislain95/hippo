import type { StyleProp, ViewStyle } from 'react-native';

import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLineOf, useSaidSync } from '@/features/offline/SyncLine';
import { Fold } from '@/ui/motion/Fold';

type Props = {
  /** The copy is read: why it is copied again is said too. */
  content: boolean;
  /** Between two blocks of what it is in. */
  gap: number;
  /** At once: the place of something under it is about to be measured. */
  still?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * What the copy is worth, over a list; nothing while there is nothing to say of it, nor any room. Apart
 * from the screen, which is not drawn again after each page of a sync.
 */
export function SyncTop({ content, gap, still, style }: Props) {
  const said = useSaidSync();
  return (
    <Fold testID="sync-top" open={said !== null} gap={gap} still={still} style={[{ gap }, style]}>
      {said === null ? null : <SyncLineOf {...said} />}
      {content ? <ResyncNotice gap={gap} /> : null}
    </Fold>
  );
}
