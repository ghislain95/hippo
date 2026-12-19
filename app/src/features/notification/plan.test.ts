import { anEdition, anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { StoredEdition } from '@/features/offline/editions';
import { NO_BREAK_SPACE } from '@/features/library/itemText';

import { HOUR_CHOICES, hourText, morningsAfter, notificationsOf, type Morning } from './plan';

// jest runs in Paris time (jest.config.js): local dates below are Paris dates.
const at = (day: number, month: number, hour: number, minute = 0) =>
  new Date(2026, month - 1, day, hour, minute).getTime();

const held = (...editions: StoredEdition[]) =>
  new Map(editions.map((stored) => [stored.edition.date, stored]));

const today = '2026-12-19';
const plan = (nowMs: number, minutes: number, editions = held()) =>
  notificationsOf(morningsAfter(nowMs, minutes), editions);

describe('morningsAfter', () => {
  it('Seven mornings are planned at the chosen hour', () => {
    const mornings = morningsAfter(at(19, 12, 21), 7 * 60 + 30);
    expect(mornings.map(({ at: ms }) => new Date(ms).toString())).toEqual(
      [20, 21, 22, 23, 24, 25].map((day) => new Date(2026, 11, day, 7, 30).toString()),
    );
    expect(mornings.map(({ day }) => day)).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
    ]);
  });

  it('Today is planned while its hour is ahead', () => {
    const mornings = morningsAfter(at(19, 12, 6, 10), 7 * 60);
    expect(mornings).toHaveLength(7);
    expect(mornings[0]).toEqual({ at: at(19, 12, 7), day: today });
    expect(mornings[6]).toEqual({ at: at(25, 12, 7), day: '2026-12-25' });
  });

  it('A change of hour keeps the local hour', () => {
    const mornings = morningsAfter(new Date(2027, 2, 24, 20).getTime(), 7 * 60);
    const day29 = mornings.find(({ day }) => day === '2027-03-29');
    expect(day29).toBeDefined();
    const local = new Date(day29!.at);
    expect([local.getHours(), local.getMinutes()]).toEqual([7, 0]);
  });

  it('plans no morning at the very minute of its hour', () => {
    expect(morningsAfter(at(19, 12, 7), 7 * 60)[0]!.day).toBe('2026-12-20');
  });
});

describe('notificationsOf', () => {
  const todayAhead = at(19, 12, 6);

  it('An edition held gives its numbers', () => {
    const edition = anEdition(today, {
      reading_minutes: 5,
      general: Array.from({ length: 9 }, (_, index) => anEditionStory({ id: index + 1 })),
    });
    const [first] = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(first).toEqual({
      id: `morning-${today}`,
      at: at(19, 12, 7),
      title: 'Ton édition est prête',
      body: `9 événements · 5${NO_BREAK_SPACE}min`,
    });
  });

  it('An edition without reading time gives the events alone', () => {
    const edition = anEdition(today, { reading_minutes: null });
    const [first] = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(first?.body).toBe('1 événement');
  });

  it('counts the next steps of the followed news among the events', () => {
    const edition = anEdition(today, {
      reading_minutes: 2,
      followed: [anEditionStory({ id: 7 })],
    });
    const [first] = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(first?.body).toBe(`2 événements · 2${NO_BREAK_SPACE}min`);
  });

  it('A calm day says so', () => {
    const edition = anEdition(today, { general: [], reading_minutes: 0 });
    const [first] = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(first).toMatchObject({
      title: 'Ton édition est prête',
      body: `Un jour calme${NO_BREAK_SPACE}: rien à raconter.`,
    });
  });

  it('Sources that could not be read say so', () => {
    const edition = anEdition(today, { general: [], sources_failed: true });
    const [first] = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(first).toMatchObject({
      title: 'Ton édition est prête',
      body: "Les sources n'ont pas pu être lues.",
    });
  });

  it('The next days promise nothing', () => {
    const edition = anEdition(today, { reading_minutes: 5 });
    const planned = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(planned).toHaveLength(7);
    for (const next of planned.slice(1)) {
      expect(next).toMatchObject({
        title: "L'édition du matin",
        body: 'Ouvre Hippo pour la recevoir.',
      });
    }
  });

  it('Today without its edition promises nothing', () => {
    const yesterday = anEdition('2026-12-18', { reading_minutes: 5 });
    const [first] = plan(todayAhead, 7 * 60, held({ edition: yesterday, read: false }));
    expect(first).toEqual({
      id: `morning-${today}`,
      at: at(19, 12, 7),
      title: "L'édition du matin",
      body: 'Ouvre Hippo pour la recevoir.',
    });
  });

  it('plans nothing for the morning of a finished edition', () => {
    const edition = anEdition(today);
    const planned = plan(todayAhead, 7 * 60, held({ edition, read: true }));
    expect(planned.map(({ id }) => id)).toEqual(
      [20, 21, 22, 23, 24, 25].map((day) => `morning-2026-12-${day}`),
    );
  });

  it("A planning at 0:30 keeps the morning after yesterday's finished edition", () => {
    const yesterday = anEdition('2026-12-18', { reading_minutes: 5 });
    const [first] = plan(at(19, 12, 0, 30), 7 * 60, held({ edition: yesterday, read: true }));
    expect(first).toEqual({
      id: `morning-${today}`,
      at: at(19, 12, 7),
      title: "L'édition du matin",
      body: 'Ouvre Hippo pour la recevoir.',
    });
  });

  it('A held edition gives no title', () => {
    const mark = 'reconnaissable';
    const story = anEditionStory({
      title: `Un titre bien ${mark}`,
      topic: `Un thème ${mark}`,
      articles: [
        {
          media: `Un média ${mark}`,
          title: `Article ${mark}`,
          url: 'https://x.example/a',
          link_only: false,
        },
      ],
    });
    const edition = anEdition(today, { general: [story], tech: [story] });
    const planned = plan(todayAhead, 7 * 60, held({ edition, read: false }));
    expect(JSON.stringify(planned)).not.toContain(mark);
  });

  it('plans a morning whose day is not today with its edition only when the copy holds it', () => {
    const mornings: Morning[] = [{ at: at(20, 12, 7), day: '2026-12-20' }];
    expect(notificationsOf(mornings, held())[0]?.title).toBe("L'édition du matin");
  });
});

describe('the hours offered', () => {
  it('are the half-hours from 5:30 to 11:00', () => {
    expect(HOUR_CHOICES.map(hourText)).toEqual([
      '5:30',
      '6:00',
      '6:30',
      '7:00',
      '7:30',
      '8:00',
      '8:30',
      '9:00',
      '9:30',
      '10:00',
      '10:30',
      '11:00',
    ]);
  });
});
