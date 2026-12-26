// Recopies every subtest of TestNextReading (backend/internal/editing/progress_test.go) under the
// same names (item-fiche design D4): the code review checks that both tables match. Then what the app
// alone says of a reading (fiche-read design D2).
import {
  isRead,
  nextReading,
  PLACE_THRESHOLD,
  placeKept,
  READ_THRESHOLD,
  type ReadingState,
  type ReadingWrite,
} from './reading';

const readingNow = Date.parse('2026-12-02T08:00:00Z');
const firstReadAt = '2026-11-01T09:00:00.000Z';
const lastWriteAt = '2026-12-01T08:00:00.000Z';
const now = new Date(readingNow).toISOString();

const toRead: ReadingState = { status: 'to_read', progress: 0, readAt: null, progressAt: null };
const inProgress: ReadingState = {
  status: 'in_progress',
  progress: 0.4,
  readAt: null,
  progressAt: lastWriteAt,
};
const read: ReadingState = {
  status: 'read',
  progress: 1,
  readAt: firstReadAt,
  progressAt: lastWriteAt,
};

const position = (p: number): ReadingWrite => ({ position: p });
const forced = (status: 'read' | 'to_read'): ReadingWrite => ({ status });

describe('TestNextReading', () => {
  test('the threshold is 95 %', () => {
    expect(READ_THRESHOLD).toBe(0.95);
  });

  test('any position moves to_read to in_progress, 0 included', () => {
    expect(nextReading(toRead, position(0), readingNow)).toEqual({
      status: 'in_progress',
      progress: 0,
      readAt: null,
      progressAt: now,
    });
  });

  test('a position below the threshold keeps in_progress', () => {
    expect(nextReading(inProgress, position(0.949), readingNow)).toEqual({
      status: 'in_progress',
      progress: 0.949,
      readAt: null,
      progressAt: now,
    });
  });

  test('a position of 0.95 or more reads the item now', () => {
    for (const p of [0.95, 1]) {
      expect(nextReading(inProgress, position(p), readingNow)).toEqual({
        status: 'read',
        progress: p,
        readAt: now,
        progressAt: now,
      });
    }
    expect(nextReading(toRead, position(0.97), readingNow)).toEqual({
      status: 'read',
      progress: 0.97,
      readAt: now,
      progressAt: now,
    });
  });

  test('a read item stays read with its first date when its position goes back or forth', () => {
    expect(nextReading(read, position(0.3), readingNow)).toEqual({
      status: 'read',
      progress: 0.3,
      readAt: firstReadAt,
      progressAt: now,
    });
    expect(nextReading(read, position(0.98), readingNow)).toEqual({
      status: 'read',
      progress: 0.98,
      readAt: firstReadAt,
      progressAt: now,
    });
  });

  test('the same position changes nothing, its date included', () => {
    expect(nextReading(inProgress, position(0.4), readingNow)).toEqual(inProgress);
    expect(nextReading(read, position(1), readingNow)).toEqual(read);
  });

  test('forced read reads now and keeps the position', () => {
    expect(nextReading(toRead, forced('read'), readingNow)).toEqual({
      status: 'read',
      progress: 0,
      readAt: now,
      progressAt: now,
    });
  });

  test('forced read with a position takes the position, below the threshold too', () => {
    expect(nextReading(inProgress, { position: 0.2, status: 'read' }, readingNow)).toEqual({
      status: 'read',
      progress: 0.2,
      readAt: now,
      progressAt: now,
    });
  });

  test('forced read on a read item keeps its first date and changes nothing', () => {
    expect(nextReading(read, forced('read'), readingNow)).toEqual(read);
  });

  test('forced to_read resets the position and clears both dates, whatever the position sent', () => {
    expect(nextReading(read, forced('to_read'), readingNow)).toEqual(toRead);
    expect(nextReading(inProgress, { position: 0.97, status: 'to_read' }, readingNow)).toEqual(
      toRead,
    );
  });

  test('forced to_read on an unread item changes nothing', () => {
    expect(nextReading(toRead, forced('to_read'), readingNow)).toEqual(toRead);
  });
});

describe('What « read » and « a place is kept » mean', () => {
  test('an item is read once opened, its end reached or not', () => {
    expect(
      (['to_read', 'in_progress', 'read'] as const).map((read_status) => isRead({ read_status })),
    ).toEqual([false, true, true]);
  });

  test('a place is kept in an item opened, its end not reached, from what rounds to 1 %', () => {
    const kept = (read_status: ReadingState['status']) =>
      [0, 0.004, 0.005, 0.45].map((read_progress) => placeKept({ read_status, read_progress }));

    expect(kept('to_read')).toEqual([false, false, false, false]);
    expect(kept('in_progress')).toEqual([false, false, true, true]);
    expect(kept('read')).toEqual([false, false, false, false]);
  });

  test('the threshold says the same as the rounded percentage', () => {
    // The last double before 0.005.
    const below = 0.005 - Number.EPSILON / 256;
    expect(below).toBeLessThan(0.005);
    const thousandths = Array.from({ length: 1_001 }, (_, n) => n / 1_000);

    for (const progress of [...thousandths, below]) {
      expect([progress, progress >= PLACE_THRESHOLD]).toEqual([
        progress,
        Math.round(progress * 100) >= 1,
      ]);
    }
  });
});
