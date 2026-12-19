import { emptyText, summaryOf } from '@/features/edition/texts';
import { eventsOf } from '@/features/edition/stories';
import type { StoredEdition } from '@/features/offline/editions';
import { parisTime } from '@/ui/dates';

import { notificationTexts } from './texts';

// The plan of the morning notifications (RG-135, morning-notification design D2, D3): pure, so
// that what iOS is handed is proven without it. No log in this module.

/** The choice of this iPhone: on or off, and the hour in minutes since midnight. */
export type MorningChoice = { on: boolean; minutes: number };

/** On, at 7:00: the choice without one kept, or with one that cannot be read (design D8). */
export const DEFAULT_CHOICE: MorningChoice = { on: true, minutes: 7 * 60 };

/** The half-hours from 5:30 to 11:00, in minutes since midnight (design D8). */
export const HOUR_CHOICES: readonly number[] = Array.from({ length: 12 }, (_, k) => 330 + 30 * k);

/** « 7:00 », « 10:30 ». */
export function hourText(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** A morning to plan: its instant, and the day of Paris whose edition it tells. */
export type Morning = { at: number; day: string };

/** What iOS is handed for one morning. */
export type PlannedNotification = { id: string; at: number; title: string; body: string };

/** How many mornings are planned at most: today and the six following days (design D2). */
const DAYS = 7;

/**
 * The mornings at `minutes` after `nowMs`, in the phone's local calendar so that a change of hour
 * keeps the hour: today when its hour is still ahead, then each of the six following days.
 */
export function morningsAfter(nowMs: number, minutes: number): Morning[] {
  const now = new Date(nowMs);
  const mornings: Morning[] = [];
  for (let k = 0; k < DAYS; k += 1) {
    const at = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + k,
      Math.floor(minutes / 60),
      minutes % 60,
    ).getTime();
    if (at > nowMs) {
      mornings.push({ at, day: parisTime(at).date });
    }
  }
  return mornings;
}

/**
 * The notifications of `mornings`, from the editions the copy holds by day: none for a finished
 * edition (RG-123), the numbers of a held one, and the promise of nothing otherwise. Only counts
 * and fixed texts: never a title, a medium or a topic (RG-12).
 */
export function notificationsOf(
  mornings: readonly Morning[],
  held: ReadonlyMap<string, StoredEdition>,
): PlannedNotification[] {
  return mornings.flatMap(({ at, day }) => {
    const stored = held.get(day);
    if (stored?.read === true) {
      return [];
    }
    const id = `morning-${day}`;
    if (stored === undefined) {
      const { awaitedTitle: title, awaitedBody: body } = notificationTexts;
      return [{ id, at, title, body }];
    }
    return [{ id, at, title: notificationTexts.readyTitle, body: bodyOf(stored) }];
  });
}

/** As the head of the edition says it, without the unread (RG-122), or why it is empty (RG-114). */
function bodyOf({ edition }: StoredEdition): string {
  return eventsOf(edition) === 0 ? emptyText(edition) : summaryOf(edition, 0);
}
