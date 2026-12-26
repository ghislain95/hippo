import { View } from 'react-native';

import { closeOf } from '@/features/offline/editions';
import { DEFAULT_GESTURES } from '@/features/offline/useGestures';
import { Notice } from '@/ui/Notice';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { EditionSection } from './EditionSection';
import { createLines } from './lines';
import type { Edition } from './stories';
import { emptyText } from './texts';

const NO_LINE = createLines();

/**
 * An edition without any event (RG-114, RG-123): why, then, when the AI set aside events close to a
 * dismissal, each section with its empty text and its close line (RG-133, RG-140). Nothing to read,
 * so no « J'ai terminé ».
 */
export function EmptyEdition({ edition }: { edition: Edition }) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const notice = <Notice icon="newspaper" text={emptyText(edition)} />;
  if (closeOf(edition, 'general').length === 0 && closeOf(edition, 'tech').length === 0) {
    return notice;
  }
  // No event: no state, no swipe, no page kept, no card.
  const shared = {
    edition,
    states: {},
    gestures: DEFAULT_GESTURES.edition,
    reducedMotion,
    pages: null,
    lines: NO_LINE,
  };
  return (
    <View style={{ gap: theme.spacing.xl }}>
      {notice}
      <EditionSection of="general" stories={[]} {...shared} />
      <EditionSection of="tech" stories={[]} {...shared} />
    </View>
  );
}
