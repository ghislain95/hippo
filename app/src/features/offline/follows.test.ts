// What is followed, read and never stored (offline-writes, news-follow design D13): the gestures of
// the queue laid over the copy, and the followed event of an event. Pure; every title is
// fictitious.
import { aFollow, aFollowStep, followHeadOf } from '@/features/offline/__fixtures__/builders';
import {
  activeCount,
  followOfEvent,
  followOfStep,
  laidOver,
  type FollowStep,
  type StoredFollow,
} from '@/features/offline/follows';
import type { QueuedFollowWrite } from '@/features/offline/queue/FollowWrites';

const DAY = '2026-12-16';
const MADE_AT = `${DAY}T04:10:00Z`;
const EDITION = { date: DAY, made_at: MADE_AT };
const HELD = aFollow({ id: '01JFOLLOW00000000000000001' });
const stored = ({ thread, ...head }: typeof HELD): StoredFollow => ({ head, thread });

let seq = 0;
function creation(id: string, position: number, accepted = false): QueuedFollowWrite {
  seq += 1;
  return {
    seq,
    followId: id,
    kind: 'follow',
    body: { id, date: DAY, made_at: MADE_AT, section: 'general', position },
    writtenMs: Date.parse('2026-12-16T07:00:00Z'),
    acceptedMs: accepted ? 1 : null,
  };
}
function change(id: string, stopped: boolean): QueuedFollowWrite {
  seq += 1;
  return {
    seq,
    followId: id,
    kind: stopped ? 'stop' : 'resume',
    body: { stopped },
    writtenMs: Date.parse('2026-12-16T07:05:00Z'),
    acceptedMs: null,
  };
}

describe('What is followed is read from the copy and the queue', () => {
  test('the origin names the event of its edition', () => {
    const shown = laidOver([stored(HELD)], [], new Map());

    expect(followOfEvent(shown, EDITION, { section: 'general', position: 1 })?.id).toBe(HELD.id);
    expect(followOfEvent(shown, EDITION, { section: 'general', position: 2 })).toBeNull();
    expect(followOfEvent(shown, EDITION, { section: 'tech', position: 1 })).toBeNull();
    expect(followOfEvent(shown, { ...EDITION, date: '2026-12-15' }, HELD.origin)).toBeNull();
  });

  test('an edition made again is another edition: none of its events is followed', () => {
    const shown = laidOver([stored(HELD)], [], new Map());

    expect(
      followOfEvent(shown, { ...EDITION, made_at: '2026-12-16T05:40:00Z' }, HELD.origin),
    ).toBeNull();
  });

  test('a next step names its followed event', () => {
    const shown = laidOver([stored(HELD)], [], new Map());

    expect(followOfStep(shown, { follow: { id: HELD.id } })?.id).toBe(HELD.id);
    expect(followOfStep(shown, { follow: { id: '01JFOLLOW00000000000000009' } })).toBeNull();
    expect(followOfStep(shown, { follow: null })).toBeNull();
  });

  test('a creation waiting shows its event, on this iPhone only', () => {
    const event: FollowStep = aFollowStep(DAY, { title: 'Le port de Lorme ferme' });
    const id = '01JFOLLOW00000000000000002';

    const [, waiting] = laidOver([stored(HELD)], [creation(id, 2)], new Map([[id, event]]));

    expect(waiting).toMatchObject({
      id,
      origin: { date: DAY, made_at: MADE_AT, section: 'general', position: 2 },
      title: 'Le port de Lorme ferme',
      startedOn: DAY,
      steps: 1,
      sent: false,
      held: false,
      thread: [event],
    });
  });

  test('a creation accepted, not yet in the copy, is sent', () => {
    const id = '01JFOLLOW00000000000000002';

    const [shown] = laidOver([], [creation(id, 2, true)], new Map([[id, null]]));

    expect(shown).toMatchObject({ id, sent: true, title: '', thread: [] });
  });

  test('a creation of a followed event the copy holds changes nothing', () => {
    const shown = laidOver([stored(HELD)], [creation(HELD.id, 1)], new Map());

    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ id: HELD.id, sent: true, held: true });
  });

  test('a stop waiting stops it now, and a taking up again clears it', () => {
    const quiet = stored(aFollow({ id: HELD.id, quiet_mornings: 5 }));

    const [stopped] = laidOver([quiet], [change(HELD.id, true)], new Map());
    expect(stopped).toMatchObject({ stoppedAt: '2026-12-16T07:05:00.000Z', stoppedBy: 'user' });
    expect(activeCount([stopped!])).toBe(0);

    const [resumed] = laidOver([quiet], [change(HELD.id, true), change(HELD.id, false)], new Map());
    expect(resumed).toMatchObject({ stoppedAt: null, stoppedBy: null, quietMornings: 0 });
  });

  test('a stop of a stopped one keeps its first date', () => {
    const quiet = aFollow({ stopped_at: '2026-12-10T05:00:00Z', stopped_by: 'quiet' });

    const [shown] = laidOver([stored(quiet)], [change(quiet.id, true)], new Map());

    expect(shown).toMatchObject({ stoppedAt: '2026-12-10T05:00:00Z', stoppedBy: 'quiet' });
    expect(followHeadOf(quiet).stopped_by).toBe('quiet');
  });

  test('a stop from a next step whose followed event the copy does not hold yet is shown', () => {
    const id = '01JFOLLOW00000000000000005';

    const [stopped] = laidOver([], [change(id, true)], new Map());
    expect(stopped).toMatchObject({ id, origin: null, title: '', held: false, stoppedBy: 'user' });
    expect(followOfStep([stopped!], { follow: { id } })?.stoppedAt).not.toBeNull();

    const [resumed] = laidOver([], [change(id, true), change(id, false)], new Map());
    expect(resumed).toMatchObject({ id, origin: null, stoppedAt: null });
    expect(followOfEvent([resumed!], EDITION, { section: 'general', position: 1 })).toBeNull();
  });

  test('a creation of an event the copy follows under another identifier is not counted twice', () => {
    const shown = laidOver(
      [stored(HELD)],
      [creation('01JFOLLOW00000000000000006', 1)],
      new Map([['01JFOLLOW00000000000000006', null]]),
    );

    expect(shown.map(({ id }) => id)).toEqual([HELD.id]);
    expect(activeCount(shown)).toBe(1);
  });
});
