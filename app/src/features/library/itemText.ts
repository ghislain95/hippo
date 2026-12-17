import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import { pathOf } from '@/features/offline/categoryTree';
import type { LibraryEntry } from '@/features/offline/queries';
import type { IconName } from '@/ui/Icon';

type ItemSummary = components['schemas']['ItemSummary'];

const kindNames: Record<ItemSummary['kind'], string> = {
  link: 'Lien',
  image: 'Image',
  note: 'Note',
};

/** The symbol of a kind, on a card and at the left of a row without category. */
export const kindIcons: Record<ItemSummary['kind'], IconName> = {
  link: 'link',
  image: 'photo',
  note: 'note.text',
};

/** Between a number and its unit, never on two lines; a label, read and not drawn, has plain ones. */
export const NO_BREAK_SPACE = '\u00a0';

/**
 * Where an item stands (RG-12, RG-13, RG-36), as the truth table of design D7 tells it. A link-only
 * item waits for nothing: it is to be filed (RG-125).
 */
export type Standing = { pending: boolean; failed: boolean; unsorted: boolean };

export function standingOf(summary: ItemSummary): Standing {
  const { status, is_private: isPrivate, link_only: linkOnly } = summary;
  const failed = status === 'failed';
  const pending =
    !isPrivate &&
    !linkOnly &&
    (status === 'queued' || status === 'extracted' || status === 'submitted');
  return {
    pending,
    failed,
    unsorted:
      summary.category_id === null && (isPrivate || linkOnly || failed || status === 'analyzed'),
  };
}

/** The whole path of an item's category, null when the copy holds no category for the item. */
export function categoryPath(category: LibraryEntry['category']): string | null {
  return category === null ? null : pathOf(category, category.parents);
}

/**
 * « site · type · temps », the site replaced by the kind when there is none; what is unknown
 * leaves no separator.
 */
export function metaParts(
  item: Pick<ItemSummary, 'kind' | 'site_name' | 'reading_minutes'>,
  contentTypeName: string | null,
): string[] {
  const origin = item.site_name || kindNames[item.kind];
  const parts = [origin];
  // A note of the type Note says it once.
  if (contentTypeName !== null && contentTypeName !== origin) {
    parts.push(contentTypeName);
  }
  if (item.reading_minutes !== null) {
    parts.push(`${item.reading_minutes}${NO_BREAK_SPACE}min`);
  }
  return parts;
}

/** The reading progress as a whole number of percents. */
export function percentRead(summary: Pick<ItemSummary, 'read_progress'>): number {
  return Math.round(Math.min(Math.max(summary.read_progress, 0), 1) * 100);
}

/** « 45 % ». */
export function percentText(summary: Pick<ItemSummary, 'read_progress'>): string {
  return `${percentRead(summary)}${NO_BREAK_SPACE}%`;
}

/**
 * The minutes left to read, 1 at least; null when the reading time is unknown. It is the
 * original's (RG-25): an estimate.
 */
export function minutesLeft(
  item: Pick<ItemSummary, 'reading_minutes' | 'read_progress'>,
): number | null {
  if (item.reading_minutes === null) {
    return null;
  }
  // 20 × 0.3 is 6.000000000000001: without the margin, one more minute.
  const left = item.reading_minutes * (1 - item.read_progress) - 1e-9;
  return Math.max(1, Math.ceil(left));
}

/**
 * The line under the title of a row: « catégorie · site · temps », the name of the category alone
 * (its path is in the label) and the kind when there is no site.
 */
export function rowMeta({ summary, category }: LibraryEntry): string {
  const name = category === null ? [] : [oneLine(category.name)];
  return [...name, ...metaParts(summary, null)].join(' · ');
}

/** The label of a card, read as one button: everything it shows. */
export function cardLabel(entry: LibraryEntry): string {
  return labelOf(entry);
}

/** The label of a row: that of a card, and its mark of an item to read. */
export function rowLabel(entry: LibraryEntry): string {
  return labelOf(entry, entry.summary.read_status === 'to_read' ? 'à lire' : undefined);
}

function labelOf(entry: LibraryEntry, reading?: string): string {
  const { summary } = entry;
  const standing = standingOf(summary);
  const kind = kindNames[summary.kind];
  const meta = metaParts(summary, entry.contentTypeName);
  const states = [
    standing.pending && 'en attente',
    standing.failed && 'échec',
    summary.is_pinned && 'épinglé',
    summary.is_private && 'privé',
    summary.read_status === 'read' && 'lu',
    summary.read_status === 'in_progress' && `en cours, ${percentRead(summary)} %`,
    reading,
  ];
  return [
    summary.title,
    categoryPath(entry.category) ?? (standing.unsorted && 'À trier'),
    // Drawn as an icon.
    !meta.includes(kind) && kind,
    ...meta,
    ...states,
  ]
    .filter(Boolean)
    .join(', ')
    .replaceAll(NO_BREAK_SPACE, ' ');
}
