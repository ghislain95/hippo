import { useState } from 'react';
import { View } from 'react-native';

import { Fold } from '@/ui/motion/Fold';
import { THREAD } from '@/ui/motion/thread';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  /** The block is there: nothing else is. */
  there: boolean;
  /** How high the block was, the ink thread above it aside; null as long as none was laid out. */
  height: number | null;
};

/**
 * After a block of Aujourd'hui that leaves: the room it had, with the one of the thread above it, closes
 * instead of being gone in one image. Empty, for the block itself cannot be in a `Fold`: its thread goes
 * behind what is above it, and counts its place from the page.
 */
export function ClosingRoom({ there, height }: Props) {
  return there || height === null ? null : <Room height={height} />;
}

function Room({ height }: { height: number }) {
  const { spacing } = useTheme();
  // Without the thread, which takes the place of the gaps on both of its sides.
  const threadless = useAccessibilityTextSize();
  const [open, setOpen] = useState(true);
  return (
    // As high as the block, then on its way as soon as it is there.
    <Fold testID="closing-room" open={open} gap={spacing.lg} onSettled={() => setOpen(false)}>
      <View style={{ height: height + (threadless ? 0 : THREAD.height - spacing.lg) }} />
    </Fold>
  );
}
