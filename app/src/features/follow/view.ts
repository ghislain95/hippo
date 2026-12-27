// What the screens show of the followed events (news-follow design D14): the bottom of an event,
// the mark of a folded one, the rows of the list and the head of a thread. Pure: « now » is given.
import type { components } from '@/api/schema.gen';
import {
  activeCount,
  FOLLOW_LIMIT,
  followOfEvent,
  followOfStep,
  type EventPlace,
  type FindFollow,
  type ShownFollow,
} from '@/features/offline/follows';
import { editionDay, parisTime, shiftDay } from '@/ui/dates';

import {
  followedSince,
  followTexts,
  listTexts,
  quietCaption,
  sinceText,
  stepCaption,
  stoppedCaption,
  stoppedThread,
} from './texts';

type Edition = components['schemas']['Edition'];
type EditionStory = components['schemas']['EditionStory'];

/** The days a stopped followed event stays, then it is deleted (RG-128). */
const KEPT_DAYS = 30;
/** The quiet mornings after which a followed event stops by itself (RG-128). */
export const QUIET_MORNINGS = 14;

/**
 * Where an event is in its edition: a next step of `followed`, or the place a creation names (D3).
 * Found by its identity among the events of the edition it was read with, else by its content, for
 * an event and an edition of two reads of the copy. Null for an event that is not of that edition.
 */
export function placeOf(
  edition: Edition,
  story: EditionStory,
): { step: true } | ({ step: false } & EventPlace) | null {
  return placeBy(edition, (event) => event === story) ?? placeBy(edition, sameContent(story));
}

/** What is followed of an event of `edition`, whoever followed it: by its place, or as a next step. */
export function followOf(edition: Edition, story: EditionStory): FindFollow {
  const place = placeOf(edition, story);
  return (follows) =>
    place === null
      ? null
      : place.step
        ? followOfStep(follows, story)
        : followOfEvent(follows, edition, place);
}

function placeBy(
  edition: Edition,
  matches: (event: EditionStory) => boolean,
): { step: true } | ({ step: false } & EventPlace) | null {
  if ((edition.followed ?? []).some(matches)) {
    return { step: true };
  }
  for (const section of ['general', 'tech'] as const) {
    const index = edition[section].findIndex(matches);
    if (index >= 0) {
      return { step: false, section, position: index + 1 };
    }
  }
  return null;
}

/** Two events of one edition never have the same title, sentences and articles. */
function sameContent(story: EditionStory): (event: EditionStory) => boolean {
  const content = JSON.stringify(story);
  return (event) => JSON.stringify(event) === content;
}

/**
 * What is followed of an event (D14), for « Suivre » under it and for any other place a gesture is
 * offered (a swipe, a menu): the same states, whatever draws them.
 */
export type FollowState =
  /** Nothing to offer: a server older than the follows, or what is followed not yet read. */
  | { kind: 'none' }
  /** Every medium of the event refuses the AI: it cannot be followed, a line says so. */
  | { kind: 'refused' }
  /**
   * Not followed; `resume`, a stopped followed event of that event, taken up again by « Suivre ».
   */
  | { kind: 'notFollowed'; resume: string | null }
  /** Not followed, and ten are: « Suivre » says so and sends nothing. */
  | { kind: 'limit'; resume: string | null }
  /** Followed; `detail` says since when, or that the next edition will be the first to look. */
  | { kind: 'followed'; id: string; detail: string }
  /** Followed on this iPhone only: its creation waits for the network. */
  | { kind: 'waiting'; id: string; detail: string };

/**
 * No edition has looked for its next step yet: a creation the copy does not hold yet, or one
 * followed today from the edition of today.
 */
const isNew = (follow: ShownFollow, today: string) =>
  !follow.held || (follow.steps === 1 && follow.quietMornings === 0 && follow.startedOn === today);

/** What a followed event says under « Suivie ». */
export function followedDetail(follow: ShownFollow, now: number): string {
  if (!follow.sent) {
    return followTexts.waiting;
  }
  return isNew(follow, editionDay(now)) ? followTexts.fromNext : sinceText(follow.startedOn);
}

/** What is followed of an event of `edition` (`follows` null until it is read). */
export function followStateOf(
  edition: Edition,
  story: EditionStory,
  follows: readonly ShownFollow[] | null,
  now: number,
): FollowState {
  const place = placeOf(edition, story);
  if (follows === null || edition.followed === undefined || place === null) {
    return { kind: 'none' };
  }
  const offer = (resume: string | null): FollowState =>
    activeCount(follows) >= FOLLOW_LIMIT
      ? { kind: 'limit', resume }
      : { kind: 'notFollowed', resume };
  const followed = (follow: ShownFollow): FollowState => ({
    kind: follow.sent ? 'followed' : 'waiting',
    id: follow.id,
    detail: followedDetail(follow, now),
  });
  if (place.step) {
    const follow = followOfStep(follows, story);
    // The copy does not hold it (yet): the step tells since when, and the queue whether it is
    // stopped.
    const since = sinceText(story.follow?.since ?? edition.date);
    if (follow === null || follow.origin === null) {
      const id = story.follow?.id ?? '';
      return follow?.stoppedAt != null ? offer(id) : { kind: 'followed', id, detail: since };
    }
    return follow.stoppedAt === null ? followed(follow) : offer(follow.id);
  }
  const follow = followOfEvent(follows, edition, place);
  if (follow !== null && follow.stoppedAt === null) {
    return followed(follow);
  }
  if (follow === null && story.articles.every(({ link_only }) => link_only === true)) {
    return { kind: 'refused' };
  }
  return offer(follow?.id ?? null);
}

/**
 * The mark of a folded event: « Suivie » when it is followed, « Du nouveau depuis hier » on a next
 * step; null otherwise.
 */
export function followMark(
  edition: Edition,
  story: EditionStory,
  follows: readonly ShownFollow[] | null,
): string | null {
  if (story.follow != null) {
    return stepCaption(story.follow.previous?.date ?? null, shiftDay(edition.date, -1));
  }
  const place = placeOf(edition, story);
  if (follows === null || edition.followed === undefined || place === null || place.step) {
    return null;
  }
  const follow = followOfEvent(follows, edition, place);
  return follow !== null && follow.stoppedAt === null ? followTexts.followed : null;
}

/** A row of the list of the followed events. */
export type ListRow = {
  follow: ShownFollow;
  caption: string;
  /** A next step this morning: the caption stands out. */
  fresh: boolean;
};

export type FollowList = { active: ListRow[]; stopped: ListRow[]; count: number };

/** The day a stopped followed event is deleted, 30 days after its stop. */
const deletedOn = (stoppedAt: string) => shiftDay(parisTime(Date.parse(stoppedAt)).date, KEPT_DAYS);

/**
 * The list (D14): those with a next step of the edition day first, then the latest step first; then
 * the stopped ones, the latest stopped first. A followed event the copy cannot name is left out.
 */
export function followList(follows: readonly ShownFollow[], now: number): FollowList {
  const today = editionDay(now);
  const named = listedFollows(follows);
  const active = named
    .filter(({ stoppedAt }) => stoppedAt === null)
    .map((follow) => activeRow(follow, today))
    .sort(
      (a, b) =>
        Number(b.fresh) - Number(a.fresh) || b.follow.lastStepOn.localeCompare(a.follow.lastStepOn),
    );
  const stopped = named
    .flatMap(({ stoppedAt, ...rest }) => (stoppedAt === null ? [] : [{ ...rest, stoppedAt }]))
    .sort((a, b) => b.stoppedAt.localeCompare(a.stoppedAt))
    .map((follow) => ({
      follow,
      caption: stoppedCaption(
        follow.stoppedBy,
        parisTime(Date.parse(follow.stoppedAt)).date,
        deletedOn(follow.stoppedAt),
      ),
      fresh: false,
    }));
  return { active, stopped, count: active.length };
}

/** The followed events the list shows, those the copy or the queue can name. */
export const listedFollows = (follows: readonly ShownFollow[]): ShownFollow[] =>
  follows.filter(({ title }) => title !== '');

function activeRow(follow: ShownFollow, today: string): ListRow {
  if (!follow.sent) {
    return { follow, caption: followTexts.waiting, fresh: false };
  }
  if (isNew(follow, today)) {
    return { follow, caption: followTexts.fromNext, fresh: false };
  }
  if (follow.lastStepOn === today && follow.steps > 1) {
    return { follow, caption: listTexts.news, fresh: true };
  }
  const left = QUIET_MORNINGS - follow.quietMornings;
  const stopsOn = follow.quietMornings >= 2 ? shiftDay(today, left) : null;
  const yesterday = follow.lastStepOn === shiftDay(today, -1);
  return { follow, caption: quietCaption(yesterday, follow.lastStepOn, stopsOn), fresh: false };
}

/** Under the title of a thread: since when it is followed, or when it will be deleted. */
export function threadStatus(follow: ShownFollow): string {
  return follow.stoppedAt === null
    ? followedSince(follow.startedOn)
    : stoppedThread(deletedOn(follow.stoppedAt));
}
