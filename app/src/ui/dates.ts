// French dates by local calendar day (library design D8), pure: « now » is always given. « Hier »
// is the day before, not 24 hours.

// A formatter keeps the time zone it was built in: one is built per date, so that a trip changes
// the dates without restarting the app, as it changes the calendar day.
function format(ms: number, options: Intl.DateTimeFormatOptions): string {
  const text = new Intl.DateTimeFormat('fr-FR', options).format(ms);
  // Intl writes « 1 décembre »; French writes « 1er décembre ».
  return text.replace(/\b1 (?=\p{L})/u, '1er ');
}

const MINUTE_MS = 60_000;

/** « Jeudi 3 décembre ». */
export function formatToday(now: number): string {
  const text = format(now, { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The date of the copy in the sync line: « de 00:10 », « d'hier, 23:50 », « du 28 novembre, 18:04 ». */
export function formatCopyDate(ms: number, now: number): string {
  const time = formatTime(ms);
  switch (calendarDay(ms, now)) {
    case 'today':
      return `de ${time}`;
    case 'yesterday':
      return `d'hier, ${time}`;
    default:
      return `du ${formatDay(ms, now)}, ${time}`;
  }
}

/**
 * The date of the last review, after « depuis ta revue » (review design D6): « de 07:05 »,
 * « d'hier, 22:30 », « de vendredi, 08:12 » from two to six days before, « du 28 novembre, 08:00 »
 * beyond.
 */
export function formatReviewDate(ms: number, now: number): string {
  const time = formatTime(ms);
  const days = daysBetween(ms, now);
  if (days === 0) {
    return `de ${time}`;
  }
  if (days === 1) {
    return `d'hier, ${time}`;
  }
  if (days >= 2 && days <= 6) {
    return `de ${format(ms, { weekday: 'long' })}, ${time}`;
  }
  return `du ${formatDay(ms, now)}, ${time}`;
}

/** When a sync succeeded, in a sentence: « à 18:04 », « hier à 18:04 », « le 28 novembre à 18:04 ». */
export function formatSyncedAt(ms: number, now: number): string {
  const time = formatTime(ms);
  switch (calendarDay(ms, now)) {
    case 'today':
      return `à ${time}`;
    case 'yesterday':
      return `hier à ${time}`;
    default:
      return `le ${formatDay(ms, now)} à ${time}`;
  }
}

/** How long ago, in Réglages: « à l'instant », « il y a 2 min », then as `formatSyncedAt`. */
export function formatAgo(ms: number, now: number): string {
  const minutes = Math.floor((now - ms) / MINUTE_MS);
  if (minutes < 1 && calendarDay(ms, now) !== 'other') {
    return "à l'instant";
  }
  if (minutes >= 1 && minutes < 60) {
    return `il y a ${minutes} min`;
  }
  return formatSyncedAt(ms, now);
}

/** The time zone of the server's month (statistics spec): the budget restarts there. */
const SERVER_TIME_ZONE = 'Europe/Paris';

/**
 * The first day of the month after `now` in Paris time, whatever the phone's time zone
 * (settings design D4): « 1er janvier ».
 */
export function formatNextMonthStart(now: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SERVER_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(now);
  const part = (type: 'year' | 'month') => Number(parts.find((p) => p.type === type)?.value);
  // `month` counts from 1: as a month index, it is the next month; December rolls over.
  const next = Date.UTC(part('year'), part('month'), 1, 12);
  return format(next, { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** When the next local day starts, whatever the length of this one. */
export function nextMidnight(now: number): number {
  const day = new Date(now);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

/** When the local week of `now` started: Monday at 00:00 (library-shelves design D6). */
export function startOfWeek(now: number): number {
  const day = new Date(now);
  const sinceMonday = (day.getDay() + 6) % 7;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - sinceMonday).getTime();
}

/** « novembre », with its year when it is not the one of `now`: « décembre 2025 ». */
export function formatMonth(ms: number, now: number): string {
  return format(ms, { month: 'long', year: sameYear(ms, now) ? undefined : 'numeric' });
}

/** « 09:38 ». */
export function formatTime(ms: number): string {
  return format(ms, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

function formatDay(ms: number, now: number): string {
  return format(ms, {
    day: 'numeric',
    month: 'long',
    year: sameYear(ms, now) ? undefined : 'numeric',
  });
}

function sameYear(a: number, b: number): boolean {
  return new Date(a).getFullYear() === new Date(b).getFullYear();
}

function calendarDay(ms: number, now: number): 'today' | 'yesterday' | 'other' {
  const today = new Date(now);
  if (sameDay(new Date(ms), today)) {
    return 'today';
  }
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  return sameDay(new Date(ms), yesterday) ? 'yesterday' : 'other';
}

/** How many local calendar days `ms` is before `now`, whatever the length of each day. */
function daysBetween(ms: number, now: number): number {
  const startOf = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((startOf(new Date(now)) - startOf(new Date(ms))) / (24 * 60 * MINUTE_MS));
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
