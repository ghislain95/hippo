import {
  editionDay,
  firstEditionDay,
  formatAgo,
  formatCopyDate,
  formatDateAlone,
  formatDayOfMonth,
  formatFullDay,
  formatMonth,
  formatNextMonthStart,
  formatSince,
  formatSyncedAt,
  formatToday,
  formatWhen,
  monthsBefore,
  nextMidnight,
  parisTime,
  shiftDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from '@/ui/dates';
import { phoneInTokyo, phoneInUtc } from '@/testing/phoneInUtc';

const at = (date: string) => Date.parse(date);

describe('Dates are French, by local calendar day', () => {
  test('the tests run in Paris time', () => {
    expect(new Date(at('2026-12-03T00:30:00+01:00')).getHours()).toBe(0);
  });

  test.each([
    ['2026-12-03T00:30:00+01:00', 'Jeudi 3 décembre'],
    ['2026-12-02T23:59:59+01:00', 'Mercredi 2 décembre'],
    ['2026-08-15T12:00:00+02:00', 'Samedi 15 août'],
    ['2027-01-01T12:00:00+01:00', 'Vendredi 1er janvier'],
    ['2026-12-21T12:00:00+01:00', 'Lundi 21 décembre'],
  ])('today, at %s', (now, expected) => {
    expect(formatToday(at(now))).toBe(expected);
  });

  test.each([
    ['2026-12-03T00:10:00+01:00', 'de 00:10'],
    ['2026-12-02T23:50:00+01:00', "d'hier, 23:50"],
    ['2026-12-02T00:00:00+01:00', "d'hier, 00:00"],
    ['2026-12-01T23:59:00+01:00', 'du 1er décembre, 23:59'],
    ['2026-11-28T18:04:00+01:00', 'du 28 novembre, 18:04'],
    ['2025-11-28T18:04:00+01:00', 'du 28 novembre 2025, 18:04'],
  ])('the copy of %s', (ms, expected) => {
    expect(formatCopyDate(at(ms), at('2026-12-03T00:30:00+01:00'))).toBe(expected);
  });

  test('yesterday is the day before, through both clock changes', () => {
    // 25 October 2026 lasts 25 hours, 29 March 2026 lasts 23.
    expect(formatCopyDate(at('2026-10-25T00:30:00+02:00'), at('2026-10-26T00:10:00+01:00'))).toBe(
      "d'hier, 00:30",
    );
    expect(formatCopyDate(at('2026-03-28T23:50:00+01:00'), at('2026-03-30T00:10:00+02:00'))).toBe(
      'du 28 mars, 23:50',
    );
    expect(formatCopyDate(at('2026-03-29T00:30:00+01:00'), at('2026-03-30T00:10:00+02:00'))).toBe(
      "d'hier, 00:30",
    );
  });

  test.each([
    ['2026-12-03T08:04:00+01:00', 'à 08:04'],
    ['2026-12-02T18:04:00+01:00', 'hier à 18:04'],
    ['2026-11-28T18:04:00+01:00', 'le 28 novembre à 18:04'],
    ['2025-11-28T18:04:00+01:00', 'le 28 novembre 2025 à 18:04'],
  ])('a sync of %s', (ms, expected) => {
    expect(formatSyncedAt(at(ms), at('2026-12-03T10:00:00+01:00'))).toBe(expected);
  });

  test.each([
    ['2026-12-03T10:00:00+01:00', "à l'instant"],
    ['2026-12-03T09:59:01+01:00', "à l'instant"],
    ['2026-12-03T09:58:00+01:00', 'il y a 2 min'],
    ['2026-12-03T09:00:01+01:00', 'il y a 59 min'],
    ['2026-12-03T09:00:00+01:00', 'à 09:00'],
    ['2026-12-02T18:04:00+01:00', 'hier à 18:04'],
    // A clock set back: the sync is in the future.
    ['2026-12-03T10:05:00+01:00', "à l'instant"],
    ['2026-12-05T10:05:00+01:00', 'le 5 décembre à 10:05'],
  ])('how long ago was %s', (ms, expected) => {
    expect(formatAgo(at(ms), at('2026-12-03T10:00:00+01:00'))).toBe(expected);
  });

  test.each([
    ['2026-12-03T23:59:00+01:00', '2026-12-04T00:00:00+01:00'],
    ['2026-12-31T12:00:00+01:00', '2027-01-01T00:00:00+01:00'],
    ['2026-10-25T00:30:00+02:00', '2026-10-26T00:00:00+01:00'],
    ['2026-03-29T00:30:00+01:00', '2026-03-30T00:00:00+02:00'],
  ])('the midnight after %s', (now, expected) => {
    expect(nextMidnight(at(now))).toBe(at(expected));
  });
});

describe('How long ago, by its largest unit', () => {
  test.each([
    ['2026-12-16T23:59:00+01:00', "aujourd'hui"],
    ['2026-12-15T23:59:00+01:00', 'il y a 1 jour'],
    ['2026-12-13T08:00:00+01:00', 'il y a 3 jours'],
    ['2026-11-17T08:00:00+01:00', 'il y a 29 jours'],
    ['2026-11-16T23:59:00+01:00', 'il y a 1 mois'],
    ['2026-10-17T08:00:00+02:00', 'il y a 1 mois'],
    ['2026-10-16T08:00:00+02:00', 'il y a 2 mois'],
    ['2025-12-17T08:00:00+01:00', 'il y a 11 mois'],
    ['2025-12-16T08:00:00+01:00', 'il y a 1 an'],
    ['2024-12-17T08:00:00+01:00', 'il y a 1 an'],
    ['2024-12-16T08:00:00+01:00', 'il y a 2 ans'],
    // A clock set back.
    ['2026-12-18T08:00:00+01:00', "aujourd'hui"],
  ])('%s was %s', (ms, expected) => {
    expect(formatSince(at(ms), at('2026-12-16T08:00:00+01:00'))).toBe(expected);
  });

  test('a month that has not that day counts from its last one', () => {
    const last = at('2027-01-31T10:00:00+01:00');
    expect(formatSince(last, at('2027-02-28T10:00:00+01:00'))).toBe('il y a 28 jours');
    expect(formatSince(last, at('2027-03-01T10:00:00+01:00'))).toBe('il y a 1 mois');
  });
});

describe('A day starts at midnight, whatever the clocks', () => {
  test.each([
    ['2026-12-16T00:00:00+01:00', 0, '2026-12-16T00:00:00+01:00'],
    ['2026-12-16T23:59:59+01:00', 30, '2026-11-16T00:00:00+01:00'],
    ['2026-11-10T00:10:00+01:00', 30, '2026-10-11T00:00:00+02:00'],
    ['2026-04-10T12:00:00+02:00', 30, '2026-03-11T00:00:00+01:00'],
  ])('%s, %d days before', (now, days, expected) => {
    expect(startOfDay(at(now), days)).toBe(at(expected));
  });
});

describe('Months are those of the local calendar', () => {
  test.each([
    ['2026-12-16T10:00:00+01:00', 0, '2026-12-01T00:00:00+01:00'],
    ['2026-12-01T00:00:00+01:00', 0, '2026-12-01T00:00:00+01:00'],
    ['2026-12-31T23:59:59+01:00', 1, '2027-01-01T00:00:00+01:00'],
    // The clocks change in between, and February has no 31st.
    ['2026-10-31T10:00:00+01:00', 0, '2026-10-01T00:00:00+02:00'],
    ['2026-01-31T10:00:00+01:00', 1, '2026-02-01T00:00:00+01:00'],
  ])('that of %s, %s after, starts at %s', (ms, after, expected) => {
    expect(startOfMonth(at(ms), after)).toBe(at(expected));
  });

  test.each([
    ['2026-12-01T00:00:00+01:00', 0],
    ['2026-11-30T23:59:59+01:00', 1],
    ['2025-12-31T23:59:59+01:00', 12],
    ['2024-01-01T00:00:00+01:00', 35],
  ])('%s is %s before December 2026', (ms, expected) => {
    expect(monthsBefore(at(ms), at('2026-12-16T10:00:00+01:00'))).toBe(expected);
  });
});

describe('The week starts on Monday, by local calendar day', () => {
  test.each([
    ['in its middle', '2026-12-16T10:00:00+01:00', '2026-12-14T00:00:00+01:00'],
    ['on Monday at 00:00', '2026-12-14T00:00:00+01:00', '2026-12-14T00:00:00+01:00'],
    ['on Sunday at 23:59', '2026-12-20T23:59:59+01:00', '2026-12-14T00:00:00+01:00'],
    ['over two months', '2026-12-03T10:00:00+01:00', '2026-11-30T00:00:00+01:00'],
    ['over two years', '2027-01-01T10:00:00+01:00', '2026-12-28T00:00:00+01:00'],
    // The clocks change on Sunday: that week lasts an hour more, or less.
    ['after the clocks go back', '2026-10-25T23:30:00+01:00', '2026-10-19T00:00:00+02:00'],
    ['after the clocks go forward', '2026-03-29T23:30:00+02:00', '2026-03-23T00:00:00+01:00'],
  ])('%s', (_name, now, expected) => {
    expect(startOfWeek(at(now))).toBe(at(expected));
  });
});

describe('A month is named, with its year when it is another', () => {
  const now = at('2027-01-01T10:00:00+01:00');

  test.each([
    ['2027-01-01T00:00:00+01:00', 'janvier'],
    ['2027-08-31T23:59:00+02:00', 'août'],
    ['2026-12-31T23:59:59+01:00', 'décembre 2026'],
    ['2025-02-01T00:00:00+01:00', 'février 2025'],
  ])('%s', (ms, expected) => {
    expect(formatMonth(at(ms), now)).toBe(expected);
  });
});

// The budget's month is the server's, in Paris time (settings design D4): run on a phone in UTC,
// so that a month taken from the phone's own time zone fails (`testing/phoneInUtc`).
describe('The next month starts in Paris time', () => {
  let restore: () => void = () => undefined;

  beforeAll(() => {
    restore = phoneInUtc();
  });

  afterAll(() => restore());

  test('these cases run on a phone in UTC', () => {
    const late = at('2027-01-31T23:30:00Z');
    expect(new Date(late).getHours()).toBe(23);
    expect(new Date(late).getMonth()).toBe(0);
    expect(new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(late)).toBe('janvier');
  });

  test.each([
    ['2026-12-07T10:00:00Z', '1er janvier'],
    ['2027-01-31T23:30:00Z', '1er mars'],
    ['2027-01-31T22:59:00Z', '1er février'],
    ['2026-11-30T23:00:00Z', '1er janvier'],
    ['2026-06-15T12:00:00Z', '1er juillet'],
  ])('the month after %s', (now, expected) => {
    expect(formatNextMonthStart(at(now))).toBe(expected);
  });
});

// The day of an edition is its date in Paris (news-today design D7, D8), wherever the phone is.
describe.each([
  ['in Paris', () => () => undefined],
  ['in UTC', phoneInUtc],
  ['in Tokyo', phoneInTokyo],
])('The days of the editions are those of Paris, on a phone %s', (_name, move) => {
  let restore: () => void = () => undefined;

  beforeAll(() => {
    restore = move();
  });

  afterAll(() => restore());

  test.each([
    ['at 04:59, the day before', '2026-12-16T04:59:59+01:00', '2026-12-15'],
    ['at 05:00, the day', '2026-12-16T05:00:00+01:00', '2026-12-16'],
    ['before midnight', '2026-12-16T23:59:59+01:00', '2026-12-16'],
    ['at midnight, still the day before', '2026-12-17T00:00:00+01:00', '2026-12-16'],
    ['over two years', '2027-01-01T04:59:00+01:00', '2026-12-31'],
    // The clocks go forward: five hours after midnight are not 05:00.
    ['on a day of 23 hours, at 04:59', '2026-03-29T04:59:00+02:00', '2026-03-28'],
    ['on a day of 23 hours, at 05:00', '2026-03-29T05:00:00+02:00', '2026-03-29'],
    ['on a day of 25 hours, at 04:59', '2026-10-25T04:59:00+01:00', '2026-10-24'],
    ['on a day of 25 hours, at 05:00', '2026-10-25T05:00:00+01:00', '2026-10-25'],
  ])('the edition day %s', (_case, now, expected) => {
    expect(editionDay(at(now))).toBe(expected);
  });

  test.each([
    ['before midnight', '2026-12-16T23:59:59+01:00', '2026-12-10'],
    ['at midnight, whatever the edition day', '2026-12-17T00:00:00+01:00', '2026-12-11'],
    ['over two years', '2027-01-03T12:00:00+01:00', '2026-12-28'],
    ['after the clocks went forward', '2026-04-01T00:30:00+02:00', '2026-03-26'],
    ['after the clocks went back', '2026-10-28T23:30:00+01:00', '2026-10-22'],
  ])('the first of the seven days %s', (_case, now, expected) => {
    expect(firstEditionDay(at(now))).toBe(expected);
  });
});

// A day as the server writes it, never through the zone of the phone (news-today design D8).
describe.each([
  ['in UTC', phoneInUtc],
  ['in Tokyo', phoneInTokyo],
])('On a phone %s', (_name, move) => {
  let restore: () => void = () => undefined;

  beforeAll(() => {
    restore = move();
  });

  afterAll(() => restore());

  test.each([
    ['2026-12-15', 'Mardi 15 décembre'],
    ['2027-01-01', 'Vendredi 1er janvier'],
    ['hier', null],
    ['2026-02-30', null],
    ['', null],
  ])('the date « %s » is written %s', (date, expected) => {
    expect(formatDateAlone(date)).toBe(expected);
  });

  test.each([
    ['2026-12-16T06:14:59+01:00', { date: '2026-12-16', minutes: 374 }],
    ['2026-12-17T00:00:00+01:00', { date: '2026-12-17', minutes: 0 }],
    ['2026-07-01T12:00:00+02:00', { date: '2026-07-01', minutes: 720 }],
  ])('at %s, the date and the minutes are those of Paris', (now, expected) => {
    expect(parisTime(at(now))).toEqual(expected);
  });
});

test('the phone in Tokyo is there', () => {
  const restore = phoneInTokyo();
  const evening = at('2026-12-16T16:00:00+01:00');
  expect(new Date(evening).getDate()).toBe(17);
  expect(new Intl.DateTimeFormat('fr-FR', { day: 'numeric' }).format(evening)).toBe('17');
  restore();
  expect(new Date(evening).getDate()).toBe(16);
});

describe('A moment alone', () => {
  const now = at('2026-12-17T10:00:00+01:00');

  test.each([
    ['2026-12-17T00:05:00+01:00', "Aujourd'hui, 00:05"],
    ['2026-12-16T23:59:00+01:00', 'Hier, 23:59'],
    ['2026-12-14T13:02:00+01:00', 'Lundi, 13:02'],
    ['2026-12-11T00:00:00+01:00', 'Vendredi, 00:00'],
    ['2026-12-10T23:59:00+01:00', '10 décembre'],
    ['2026-09-01T08:00:00+02:00', '1er septembre'],
    ['2025-12-17T10:00:00+01:00', '17 décembre 2025'],
    // A site may date an article in the future.
    ['2026-12-19T10:00:00+01:00', '19 décembre'],
  ])('%s', (ms, expected) => {
    expect(formatWhen(at(ms), now)).toBe(expected);
  });
});

describe('A day in full', () => {
  test.each([
    ['2026-12-22T10:00:00+01:00', '22 décembre 2026'],
    ['2027-01-01T00:00:00+01:00', '1er janvier 2027'],
    // Already the day after on the phone.
    ['2026-12-22T23:30:00Z', '23 décembre 2026'],
  ])('%s is %s, its year always written', (ms, expected) => {
    expect(formatFullDay(at(ms))).toBe(expected);
  });
});

describe('A day of a followed event (news-follow design D14)', () => {
  test.each([
    ['2026-12-15', '15 décembre'],
    ['2027-01-01', '1er janvier'],
    ['2026-02-30', null],
    ['hier', null],
  ])('%s is written %s, whatever the time zone', (date, expected) => {
    const back = phoneInTokyo();
    try {
      expect(formatDayOfMonth(date)).toBe(expected);
    } finally {
      back();
    }
  });

  test.each([
    ['2026-12-10', 30, '2027-01-09'],
    ['2026-12-17', 9, '2026-12-26'],
    ['2026-03-29', 1, '2026-03-30'],
    ['2026-01-01', -1, '2025-12-31'],
  ])('%s and %d days make %s', (date, days, expected) => {
    expect(shiftDay(date, days)).toBe(expected);
  });
});
