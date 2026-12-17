// Which edition Aujourd'hui shows, and what it says without one (news-today design D7, D8). Pure.
import type { HeldMornings, Morning } from '@/features/offline/editions';
import { firstEditionDay, parisTime } from '@/ui/dates';

/** 06:15, the time Ghislain was promised; until then the edition is awaited. */
const PROMISED_AT = 6 * 60 + 15;
/** From noon on, the NAS makes no edition any more (RG-114). */
const NOON = 12 * 60;

export type ShownEdition =
  /** The copy never held an edition, or holds none of the seven days. */
  | { kind: 'nothing' }
  /** The edition of the edition day; `past` between midnight and 05:00, when it is yesterday's. */
  | { kind: 'edition'; past: boolean; others: boolean }
  /** Not there, while another morning is: to come, not arrived, or none for sure. */
  | { kind: 'missing'; why: 'awaited' | 'late' | 'none'; others: true };

export function shownEdition(now: number, held: HeldMornings): ShownEdition {
  const { date, minutes } = parisTime(now);
  const others = pastMornings(now, held).length > 0;
  if (held.mornings.some((morning) => morning.date === held.day)) {
    return { kind: 'edition', past: held.day !== date, others };
  }
  if (!others) {
    return { kind: 'nothing' };
  }
  if (minutes < PROMISED_AT) {
    return { kind: 'missing', why: 'awaited', others };
  }
  const checked = held.checkedMs === null ? null : parisTime(held.checkedMs);
  const none = checked !== null && checked.date === date && checked.minutes >= NOON;
  return { kind: 'missing', why: none ? 'none' : 'late', others };
}

/** The mornings of the last seven days but the one Aujourd'hui shows, the latest first (RG-124). */
export function pastMornings(now: number, { day, mornings }: HeldMornings): Morning[] {
  const first = firstEditionDay(now);
  return mornings.filter(({ date }) => date !== day && date >= first);
}
