import { useCallback } from 'react';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { useMeasuredPage } from '@/ui/motion/usePageEnd';

import type { useReadingPosition } from './useReadingPosition';

type Frame = ReturnType<typeof useReadingPosition>['frame'];

/**
 * The strokes under the titles of a fiche, drawn as it is scrolled (touch-and-depth design D5): the `page`
 * it gives to `StrokeScope`, and `measure`, to call each time the fiche or its content is laid out. The
 * native bar is `barHeight` high; `covered` is what floats over the bottom of the fiche.
 */
export function useFicheStrokes(
  distance: ScrollDistance,
  frame: Frame,
  { barHeight, covered }: { barHeight: number; covered: number },
) {
  const { page, measure: tell } = useMeasuredPage(distance);
  const measure = useCallback(() => {
    const { height, contentHeight, insetBottom } = frame();
    if (height !== null) {
      const between = height - barHeight - insetBottom;
      tell({ visible: between - covered, between, content: contentHeight });
    }
  }, [frame, tell, barHeight, covered]);
  return { page, measure };
}
