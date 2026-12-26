// What the fiche shows of what its note asked to search and to compare (RG-145, RG-158, capture-note
// design D22): the answer to each request, where the one without answer stands, and what VoiceOver
// reads of a row. Pure.
import type { components } from '@/api/schema.gen';
import type { FicheEntry } from '@/features/offline/queries';
import { noteRequestsOf } from '@/features/offline/noteRequests';
import { isPastMonthOf } from '@/ui/dates';

import { foundSentencesOf, type FoundSentence } from './supplement';
import { askedText, comparedOriginText, standingTexts, webOriginText } from './texts';

type NoteRequest = components['schemas']['NoteRequest'];
export type RequestKind = components['schemas']['NoteRequestKind'];
export type ComparedRow = components['schemas']['ComparedRow'];

/** Another fiche set beside this one. */
export type ComparedTable = {
  /** The other item. */
  id: string;
  /** Its title in the copy, always the current one. */
  title: string;
  rows: ComparedRow[];
};

type Answered = {
  /** The question exactly as it left, or the words looked for. */
  asked: string;
  /** Tells an answer from a later one. */
  answeredAt: string;
  /** Who wrote it, and when. */
  origin: string;
};
export type SearchAnswer = Answered & { sentences: FoundSentence[] };
export type ComparisonAnswer = Answered & { tables: ComparedTable[] };

/** The states a request without answer can be in; one of a newer server is none of them. */
export type StandingState = keyof typeof standingTexts;

/** A request that has no answer yet, or got none. */
export type Standing = {
  kind: RequestKind;
  state: StandingState;
  /** When this state began, in milliseconds; not a number for a date that cannot be read. */
  stateAt: number;
  /** What the note asks. */
  asked: string;
  /** The same, as it is written above the state; null when it is read there already. */
  question: string | null;
};

/** What the block of a request shows: one of the two at least. */
export type RequestBlock<Answer> = { answer: Answer | null; standing: Standing | null };
export type ShownRequests = {
  web: RequestBlock<SearchAnswer> | null;
  compare: RequestBlock<ComparisonAnswer> | null;
};

/** An answer the user removed: a later one, to other words, is another. */
export type RemovedAnswer = { itemId: string; kind: RequestKind; answeredAt: string };

/**
 * What the fiche of an item shows of the requests of its note; nothing without a fiche, of an answer
 * in `removed`, that the copy may still hold, nor of a fiche compared that the copy does not hold.
 */
export function requestsOf(
  { item, otherTitles }: Pick<FicheEntry, 'item' | 'otherTitles'>,
  removed: readonly RemovedAnswer[],
): ShownRequests {
  const requests = item.fiche ? noteRequestsOf(item) : [];
  const requestOf = (wanted: RequestKind): NoteRequest | null => {
    const request = requests.find(({ kind }) => kind === wanted);
    const isRemoved = removed.some(
      (gone) =>
        gone.itemId === item.id &&
        gone.kind === wanted &&
        gone.answeredAt === request?.answer?.answered_at,
    );
    return request === undefined ? null : isRemoved ? withoutAnswer(request) : request;
  };
  const web = requestOf('web');
  const compare = requestOf('compare');
  return {
    web: web && blockOf(web, searchAnswerOf(web.answer), item.is_private),
    compare:
      compare && blockOf(compare, comparisonAnswerOf(compare.answer, otherTitles), item.is_private),
  };
}

/** What is left once the answer is removed: the server drops the request for the same words with it. */
function withoutAnswer(request: NoteRequest): NoteRequest | null {
  return request.asked === request.answer?.asked ? null : { ...request, answer: null };
}

function blockOf<Answer extends Answered>(
  request: NoteRequest,
  answer: Answer | null,
  isPrivate: boolean,
): RequestBlock<Answer> | null {
  // Nothing of a private item leaves (RG-12): what waits, or could be asked again, is not said.
  const isHushed = isPrivate && !FOUND_NOTHING.has(request.state);
  const standing = isHushed ? null : standingOf(request, answer?.asked ?? null);
  return answer === null && standing === null ? null : { answer, standing };
}

/** `above`: the words of the answer shown over it. */
function standingOf(
  { kind, state, state_at: at, asked }: NoteRequest,
  above: string | null,
): Standing | null {
  if (asked === null || !isStanding(state)) {
    return null;
  }
  const written = askedText(kind, asked);
  // Said by the sentence of this state itself.
  const isSaid = state === 'no_fiche';
  return {
    kind,
    state,
    stateAt: Date.parse(at),
    asked,
    question: isSaid || written === above ? null : written,
  };
}

/** The states of a request that was done, without an answer. */
const FOUND_NOTHING: ReadonlySet<string> = new Set(['nothing', 'no_fiche']);

const isStanding = (state: string): state is StandingState => Object.hasOwn(standingTexts, state);

function searchAnswerOf(answer: NoteRequest['answer']): SearchAnswer | null {
  if (answer === null || answer.sentences.length === 0) {
    return null;
  }
  return {
    asked: askedText('web', answer.asked),
    answeredAt: answer.answered_at,
    origin: webOriginText(answer.answered_at),
    sentences: foundSentencesOf(answer.sentences),
  };
}

function comparisonAnswerOf(
  answer: NoteRequest['answer'],
  otherTitles: FicheEntry['otherTitles'],
): ComparisonAnswer | null {
  const tables = (answer?.compared ?? []).flatMap(({ item_id: id, rows }) => {
    const title = otherTitles[id];
    return title === undefined ? [] : [{ id, title, rows }];
  });
  if (answer === null || tables.length === 0) {
    return null;
  }
  return {
    asked: askedText('compare', answer.asked),
    answeredAt: answer.answered_at,
    origin: comparedOriginText(answer.answered_at),
    tables,
  };
}

/** How long an answer is promised within the quarter of an hour: a copy read offline may be days old. */
const SOON_MS = 30 * 60_000;

/** Where a request without answer stands at `now`, in words (RG-81, RG-158). */
export function standingText({ kind, state, stateAt, asked }: Standing, now: number): string {
  const since = Number.isNaN(stateAt) ? null : stateAt;
  // The month it was put off to has come: it leaves with the next ones, the copy does not know yet.
  const isDue = state === 'postponed' && since !== null && isPastMonthOf(since, now);
  return standingTexts[isDue ? 'waiting' : state]({
    kind,
    asked,
    // False for a date that cannot be read: nothing is promised.
    soon: !isDue && now - stateAt <= SOON_MS,
    since,
  });
}
