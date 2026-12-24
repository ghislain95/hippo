import type { Href } from 'expo-router';

import { NO_BREAK_SPACE, percentRead, percentText } from '@/features/library/itemText';
import type { LibraryEntry, ReviewCounts } from '@/features/offline/queries';
import { filedCount, proposalCount, REVIEW_TITLE } from '@/features/review/texts';
import { itemCount } from '@/ui/itemCount';

export type SceneText = {
  /** In small, over the sentence. */
  overline: string | null;
  sentence: string;
  /** Whether the title of an item is in it: of any length, the only part that may be cut. */
  holdsTitle: boolean;
  /** The item it names is private: its lock is beside the sentence. */
  isPrivate: boolean;
  detail: string | null;
  action: {
    label: string;
    /** Understood alone. */
    accessibilityLabel: string;
    opens: Href;
  };
};

/**
 * The one thing to do that the scene of Aujourd'hui says (today-scene design D6), the first that
 * holds: the review that waits, else the item read last. Null otherwise: the date is then said alone.
 * Undefined while the copy has not answered. The mascot speaks, from counts: the AI writes nothing here.
 */
export function sceneText(
  today: { review: ReviewCounts | null; resume: Pick<LibraryEntry, 'summary'> | null } | undefined,
): SceneText | null | undefined {
  if (today === undefined) {
    return undefined;
  }
  if (today.review) {
    const { items } = today.review;
    const proposals = proposalCount(today.review);
    return {
      overline: REVIEW_TITLE,
      sentence: `J'ai rangé ${itemCount(items)}.`,
      holdsTitle: false,
      isPrivate: false,
      detail: proposals,
      action: {
        label: 'Faire la revue',
        accessibilityLabel: ['Faire la revue', filedCount(items), proposals]
          .filter((part) => part !== null)
          .join(', '),
        opens: '/review',
      },
    };
  }
  if (today.resume) {
    const { summary } = today.resume;
    const title = `«${NO_BREAK_SPACE}${summary.title}${NO_BREAK_SPACE}»`;
    const percent = percentRead(summary);
    return {
      overline: null,
      sentence:
        // Just opened: « à 0 % » would say that nothing was read.
        percent === 0
          ? `Tu as commencé ${title}.`
          : `Tu en étais à ${percentText(summary)} de ${title}.`,
      holdsTitle: true,
      isPrivate: summary.is_private,
      detail: null,
      action: {
        label: 'Reprendre',
        accessibilityLabel: [
          'Reprendre',
          summary.title,
          ...(summary.is_private ? ['privé'] : []),
          'en cours',
          ...(percent === 0 ? [] : [`${percent} %`]),
        ].join(', '),
        opens: { pathname: '/item/[id]', params: { id: summary.id } },
      },
    };
  }
  return null;
}

/** One line of each, blank: what the scene keeps free while the copy has not answered. */
export const UNKNOWN_TEXT: SceneText = {
  overline: NO_BREAK_SPACE,
  sentence: NO_BREAK_SPACE,
  holdsTitle: false,
  isPrivate: false,
  detail: null,
  action: { label: NO_BREAK_SPACE, accessibilityLabel: '', opens: '/review' },
};
