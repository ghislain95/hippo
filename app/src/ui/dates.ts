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
  return capitalised(format(now, { weekday: 'long', day: 'numeric', month: 'long' }));
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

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

/**
 * How long ago a day was, by its largest unit: « il y a 12 jours », « il y a 2 mois », « il y a
 * 1 an »; « aujourd'hui » for the day itself.
 */
export function formatSince(ms: number, now: number): string {
  const days = daysBetween(ms, now);
  if (days < 1) {
    return "aujourd'hui";
  }
  // The last one may not be over yet.
  const months = monthsBefore(ms, now) - (new Date(now).getDate() < new Date(ms).getDate() ? 1 : 0);
  if (months < 1) {
    return `il y a ${days} ${days === 1 ? 'jour' : 'jours'}`;
  }
  const years = Math.floor(months / 12);
  return years < 1 ? `il y a ${months} mois` : `il y a ${years} ${years === 1 ? 'an' : 'ans'}`;
}

/**
 * A moment alone, as a value: « Aujourd'hui, 07:05 », « Hier, 13:02 », « Lundi, 13:02 » from two to
 * six days before, « 9 septembre » beyond.
 */
export function formatWhen(ms: number, now: number): string {
  const days = daysBetween(ms, now);
  if (days < 0 || days > 6) {
    return formatDay(ms, now);
  }
  const day =
    days === 0 ? "Aujourd'hui" : days === 1 ? 'Hier' : capitalised(format(ms, { weekday: 'long' }));
  return `${day}, ${formatTime(ms)}`;
}

/** The server's time zone: the budget's month and the days of the editions are counted in it. */
const SERVER_TIME_ZONE = 'Europe/Paris';

type ParisFields = Record<'year' | 'month' | 'day' | 'hour' | 'minute', number>;

/** The date and the time in Paris, whatever the phone's time zone; `month` counts from 1. */
function inParis(ms: number): ParisFields {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SERVER_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(ms);
  const part = (type: keyof ParisFields) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: part('year'),
    month: part('month'),
    day: part('day'),
    // Some versions of Intl write midnight « 24 ».
    hour: part('hour') % 24,
    minute: part('minute'),
  };
}

/**
 * The first day of the month after `now` in Paris time, whatever the phone's time zone
 * (settings design D4): « 1er janvier ».
 */
export function formatNextMonthStart(now: number): string {
  const { year, month } = inParis(now);
  // `month` counts from 1: as a month index, it is the next month; December rolls over.
  const next = Date.UTC(year, month, 1, 12);
  return format(next, { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** Whether the month in Paris is, at `now`, a later one than at `since`: the day named above has come. */
export function isPastMonthOf(since: number, now: number): boolean {
  const [from, to] = [inParis(since), inParis(now)];
  return to.year * 12 + to.month > from.year * 12 + from.month;
}

/** The hour in Paris from which the edition of the day is awaited (news-today design D7). */
const EDITION_HOUR = 5;

/** How many days keep their edition at hand, the one of today included (RG-124). */
const EDITION_DAYS = 7;

/**
 * The day whose edition is read at `now`, as `YYYY-MM-DD` (news-today design D7): the date in
 * Paris, the day before until 05:00.
 */
export function editionDay(now: number): string {
  return parisDate(now, inParis(now).hour < EDITION_HOUR ? 1 : 0);
}

/** The first of the seven days whose edition is kept at `now`, as `YYYY-MM-DD` (RG-124). */
export function firstEditionDay(now: number): string {
  return parisDate(now, EDITION_DAYS - 1);
}

/** The date in Paris, as `YYYY-MM-DD`, and the minutes its clock shows since midnight. */
export function parisTime(ms: number): { date: string; minutes: number } {
  const { hour, minute } = inParis(ms);
  return { date: parisDate(ms, 0), minutes: hour * 60 + minute };
}

/**
 * « Mardi 15 décembre »: a day written `YYYY-MM-DD`, whatever the phone's time zone; null for
 * anything else.
 */
export function formatDateAlone(date: string): string | null {
  const noon = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T12:00:00Z`) : NaN;
  // Some engines take 30 February for 2 March.
  if (Number.isNaN(noon) || new Date(noon).toISOString().slice(0, 10) !== date) {
    return null;
  }
  return capitalised(
    format(noon, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  );
}

/**
 * « 15 décembre », « 1er janvier »: a day written `YYYY-MM-DD`, as `formatDateAlone`, without its
 * weekday.
 */
export function formatDayOfMonth(date: string): string | null {
  return formatDateAlone(date) === null
    ? null
    : format(Date.parse(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/**
 * The day `days` after a day written `YYYY-MM-DD` (before, when negative), written the same way.
 */
export function shiftDay(date: string, days: number): string {
  const noon = Date.parse(`${date}T12:00:00Z`);
  return new Date(noon + days * 86_400_000).toISOString().slice(0, 10);
}

/** The date in Paris, `daysBefore` days before: by date, a day may last 23 or 25 hours. */
function parisDate(now: number, daysBefore: number): string {
  const { year, month, day } = inParis(now);
  return new Date(Date.UTC(year, month - 1, day - daysBefore)).toISOString().slice(0, 10);
}

/** When the next local day starts, whatever the length of this one. */
export function nextMidnight(now: number): number {
  const day = new Date(now);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
}

/** When the local day of `now` started, or the one `daysBefore` days before it. */
export function startOfDay(now: number, daysBefore = 0): number {
  const day = new Date(now);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - daysBefore).getTime();
}

/** When the local week of `now` started: Monday at 00:00 (library-shelves design D6). */
export function startOfWeek(now: number): number {
  const day = new Date(now);
  const sinceMonday = (day.getDay() + 6) % 7;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - sinceMonday).getTime();
}

/** When the local month of `ms` started, or the one `monthsAfter` months after it. */
export function startOfMonth(ms: number, monthsAfter = 0): number {
  const day = new Date(ms);
  return new Date(day.getFullYear(), day.getMonth() + monthsAfter, 1).getTime();
}

/** How many local months the one of `ms` is before the one of `now`, whatever their days. */
export function monthsBefore(ms: number, now: number): number {
  const [from, to] = [new Date(ms), new Date(now)];
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

/** « novembre », with its year when it is not the one of `now`: « décembre 2025 ». */
export function formatMonth(ms: number, now: number): string {
  return format(ms, { month: 'long', year: sameYear(ms, now) ? undefined : 'numeric' });
}

/** « 09:38 ». */
export function formatTime(ms: number): string {
  return format(ms, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/** « 22 décembre 2026 »: a day whose year is always written, for what does not refresh by itself. */
export function formatFullDay(ms: number): string {
  return format(ms, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** « 3 novembre », with its year when it is not the one of `now`: « 3 novembre 2025 ». */
export function formatDay(ms: number, now: number): string {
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
