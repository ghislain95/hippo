// Which edition Aujourd'hui shows, and what it says of the one of the day (news-today design D7, D8;
// edition-redesign design D7). Pure.
import type { HeldMornings, Morning } from '@/features/offline/editions';
import { firstEditionDay, parisTime } from '@/ui/dates';

/** From 05:00, the edition of the day is awaited, and a line says so above the one of yesterday. */
const AWAITED_FROM = 5 * 60;
/** 06:15, the time Ghislain was promised; until then the edition is awaited. */
const PROMISED_AT = 6 * 60 + 15;
/** From noon on, the NAS makes no edition any more (RG-114). */
const NOON = 12 * 60;

/** What is known of the edition of the day while the copy does not hold it. */
export type Awaited = 'awaited' | 'late' | 'none';

export type BlockState =
  /** The copy never held an edition, or holds none of the seven days. */
  | { kind: 'nothing' }
  /**
   * The edition of the day, or, until it is in the copy, the one of yesterday (`past`), under what
   * is known of the one of the day from 05:00 (`awaited`).
   */
  | { kind: 'edition'; past: boolean; awaited: Awaited | null; others: boolean }
  /**
   * Neither of the day nor of yesterday, while another morning is: what is known of the day's from
   * 05:00, nothing before (`why` null).
   */
  | { kind: 'missing'; why: Awaited | null; others: true };

/**
 * What Aujourd'hui shows (RG-122): the edition of the day in Paris when the copy holds it, else the
 * one of yesterday, which `heldMornings` gives as `day`; and from 05:00, until the day's is there,
 * a line that says what is known of it.
 */
export function blockState(now: number, held: HeldMornings): BlockState {
  const { date, minutes } = parisTime(now);
  const others = pastMornings(now, held).length > 0;
  if (held.mornings.some((morning) => morning.date === held.day)) {
    const past = held.day !== date;
    return {
      kind: 'edition',
      past,
      awaited: past && minutes >= AWAITED_FROM ? awaitedOf(now, held) : null,
      others,
    };
  }
  if (!others) {
    return { kind: 'nothing' };
  }
  return {
    kind: 'missing',
    why: minutes >= AWAITED_FROM ? awaitedOf(now, held) : null,
    others,
  };
}

/** Until 06:15 it is to come; then it is late, or none for sure once the server said so after noon. */
function awaitedOf(now: number, { checkedMs }: HeldMornings): Awaited {
  const { date, minutes } = parisTime(now);
  if (minutes < PROMISED_AT) {
    return 'awaited';
  }
  const checked = checkedMs === null ? null : parisTime(checkedMs);
  return checked !== null && checked.date === date && checked.minutes >= NOON ? 'none' : 'late';
}

/** The mornings of the last seven days but the one Aujourd'hui shows, the latest first (RG-124). */
export function pastMornings(now: number, { day, mornings }: HeldMornings): Morning[] {
  const first = firstEditionDay(now);
  return mornings.filter(({ date }) => date !== day && date >= first);
}
