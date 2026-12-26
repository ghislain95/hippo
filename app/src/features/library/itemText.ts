import type { components } from '@/api/schema.gen';
import { oneLine } from '@/features/classification/names';
import { pathOf } from '@/features/offline/categoryTree';
import type { LibraryEntry } from '@/features/offline/queries';
import { isRead, placeKept } from '@/features/offline/reading';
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

/** The place a fiche was left at (RG-75), in a sentence or a label: « laissé à 45 % ». */
export function placeText(summary: Pick<ItemSummary, 'read_progress'>): string {
  return `laissé à ${percentText(summary)}`;
}

/** Where the reading stands, in words: « À lire », « Lu », « Lu, laissé à 45 % » while its place is kept. */
export function readingText(summary: ItemSummary): string {
  if (!isRead(summary)) {
    return 'À lire';
  }
  return placeKept(summary) ? `Lu, ${placeText(summary)}` : 'Lu';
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

/** The place of the category in a label: its whole path, « À trier », or null when it has neither. */
export function filingLabel({ summary, category }: LibraryEntry): string | null {
  return categoryPath(category) ?? (standingOf(summary).unsorted ? 'À trier' : null);
}

/** What the badges, the pin and the lock of an item tell, in a label; empty for an ordinary one. */
export function stateLabels(summary: ItemSummary): string[] {
  const { pending, failed } = standingOf(summary);
  return [
    ...(pending ? ['en attente'] : []),
    ...(failed ? ['échec'] : []),
    ...(summary.is_pinned ? ['épinglé'] : []),
    ...(summary.is_private ? ['privé'] : []),
  ];
}

/** `metaParts` in a label, after the kind: a card draws it as an icon when its words do not say it. */
export function metaLabels(...item: Parameters<typeof metaParts>): string[] {
  const kind = kindNames[item[0].kind];
  const meta = metaParts(...item);
  return meta.includes(kind) ? meta : [kind, ...meta];
}

function labelOf(entry: LibraryEntry, reading?: string): string {
  const { summary } = entry;
  const states = [
    ...stateLabels(summary),
    isRead(summary) && readingText(summary).toLowerCase(),
    reading,
  ];
  return [
    summary.title,
    filingLabel(entry),
    ...metaLabels(summary, entry.contentTypeName),
    ...states,
  ]
    .filter(Boolean)
    .join(', ')
    .replaceAll(NO_BREAK_SPACE, ' ');
}
