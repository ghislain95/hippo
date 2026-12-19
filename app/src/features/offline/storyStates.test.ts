// The overlay of the states of the events (edition-redesign design D14), pure.
import { anEdition, anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { QueuedStoryMark } from '@/features/offline/queue/StoryMarks';
import { laidOverStates, markedStory, stateOf, UNMARKED } from '@/features/offline/storyStates';

const EDITION = anEdition('2026-12-16', {
  general: [anEditionStory({ id: 31 }), anEditionStory({ id: 32 })],
});

function mark(overrides: Partial<QueuedStoryMark>): QueuedStoryMark {
  return {
    date: EDITION.date,
    madeAt: EDITION.made_at,
    storyId: 31,
    field: 'read',
    value: true,
    writtenMs: 1,
    acceptedMs: null,
    ...overrides,
  };
}

describe('laidOverStates', () => {
  test('without any state known, no event is read nor dismissed', () => {
    expect(laidOverStates(EDITION, null, false, [])).toEqual({ 31: UNMARKED, 32: UNMARKED });
  });

  test('the server states, then the finish, then the marks in their order', () => {
    const held = [
      { id: 31, read: false, dismissed: false },
      { id: 32, read: false, dismissed: true },
    ];
    const marks = [
      mark({ field: 'read', value: false, writtenMs: 2 }),
      mark({ storyId: 32, field: 'dismissed', value: false, writtenMs: 3 }),
    ];

    expect(laidOverStates(EDITION, held, true, marks)).toEqual({
      31: { read: false, dismissed: false },
      32: { read: true, dismissed: false },
    });
  });

  test('a mark of another making of the edition, or of an unknown event, changes nothing', () => {
    const marks = [mark({ madeAt: '2026-12-16T05:00:00Z' }), mark({ storyId: 99 })];

    expect(laidOverStates(EDITION, null, false, marks)).toEqual({ 31: UNMARKED, 32: UNMARKED });
  });

  test('a state of an event the edition does not hold is left out', () => {
    const held = [{ id: 99, read: true, dismissed: true }];

    expect(laidOverStates(EDITION, held, false, [])).toEqual({ 31: UNMARKED, 32: UNMARKED });
  });
});

describe('an event without identifier', () => {
  test('is unmarked and cannot be marked', () => {
    // As a server older than the marks answers it.
    const story = { ...anEditionStory(), id: undefined };

    expect(stateOf({ 1: { read: true, dismissed: true } }, story)).toEqual(UNMARKED);
    expect(markedStory(EDITION, story)).toBeNull();
    expect(markedStory(EDITION, { id: 31 })).toEqual({
      date: EDITION.date,
      madeAt: EDITION.made_at,
      storyId: 31,
    });
  });
});
