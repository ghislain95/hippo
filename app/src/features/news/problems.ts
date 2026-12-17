// What is said of an answer about the watch (news-sources design D6, D11): an outcome keeps no
// address nor name. Pure.
import { alertOf, type AlertText, type WriteOutcome } from '@/features/classification/problems';

import { newsTexts } from './texts';

const PROBLEM = 'urn:hippo:problem:';

const slugOf = (outcome: WriteOutcome<unknown>): string | null =>
  outcome.kind === 'refused' && outcome.type?.startsWith(PROBLEM)
    ? outcome.type.slice(PROBLEM.length)
    : null;

/**
 * What a change is about: a link is of both, and the server does not say which one is gone. A new
 * one may be there although no answer came.
 */
export type Subject = 'topic' | 'feed' | 'link' | 'newTopic' | 'newFeed';

const GONE: Record<Subject, string> = {
  topic: newsTexts.topicGone,
  newTopic: newsTexts.topicGone,
  feed: newsTexts.feedGone,
  newFeed: newsTexts.feedGone,
  link: newsTexts.linkGone,
};

/** The alert that tells an outcome; null when nothing is said by an alert. */
export function alertFor(outcome: WriteOutcome<unknown>, subject: Subject): AlertText | null {
  if (outcome.kind === 'gone') {
    return { title: GONE[subject] };
  }
  if (outcome.kind === 'noAnswer' && (subject === 'newTopic' || subject === 'newFeed')) {
    return {
      title: newsTexts.noAnswer,
      message: subject === 'newTopic' ? newsTexts.maybeCreated : newsTexts.maybeAdded,
    };
  }
  // The same words as for any other change made on the server.
  return alertOf(outcome, 'category');
}

export type Failure = { title: string; text: string };

const LOOKUP: ReadonlyMap<string | null, Failure> = new Map([
  [
    'no-feed',
    {
      title: 'Aucun flux trouvé',
      text: "Ce site ne publie pas la liste de ses nouveautés. Si tu connais l'adresse de son flux, colle-la ici.",
    },
  ],
  [
    'site-unreachable',
    { title: 'Le site ne répond pas', text: "Vérifie l'adresse, ou réessaie plus tard." },
  ],
  [
    'address-not-public',
    {
      title: 'Adresse refusée',
      text: 'Elle mène à un réseau local ou privé : Hippo ne lit que les sites publics.',
    },
  ],
  [
    'invalid-url',
    { title: "Ce n'est pas une adresse", text: "Écris celle d'un site, par exemple exemple.fr." },
  ],
]);

/** Why a search found nothing, and what to do. */
export function lookupFailure(outcome: WriteOutcome<unknown>): Failure {
  if (outcome.kind === 'noAnswer') {
    return {
      title: 'Le NAS ne répond pas',
      text: "C'est lui qui cherche. Réessaie une fois connecté.",
    };
  }
  const known = LOOKUP.get(slugOf(outcome));
  const said = outcome.kind === 'refused' || outcome.kind === 'tokenRefused';
  const alert = known === undefined && said ? alertOf(outcome, 'category') : null;
  return (
    known ?? {
      title: alert?.title ?? 'Recherche impossible',
      text: alert?.message ?? 'Réessaie dans un instant.',
    }
  );
}

/** Why a source tried again still fails; null when an alert says it. */
export function retryFailure(outcome: WriteOutcome<unknown>): string | null {
  switch (slugOf(outcome)) {
    case 'site-unreachable':
      return newsTexts.stillUnreachable;
    case 'no-feed':
      return newsTexts.stillNoFeed;
    default:
      return null;
  }
}
