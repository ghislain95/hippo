// What the answer to a management write means, and what is said of it (explore design D7). Pure:
// an outcome keeps a status, a problem type and the server's `detail`, never the request.

export type WriteOutcome<T> =
  | { kind: 'done'; data: T }
  /** 409 `name-taken`. */
  | { kind: 'nameTaken' }
  /** 404: removed meanwhile. */
  | { kind: 'gone' }
  | { kind: 'tokenRefused' }
  /** No network, a gateway error, or no answer within the bound. */
  | { kind: 'noAnswer' }
  | { kind: 'refused'; status: number; type: string | null; detail: string | null }
  /** Another write waits: nothing was sent. */
  | { kind: 'busy' };

/** What the generated client answers (openapi-fetch): `data` when ok, else `error`. */
export type ClientAnswer<T> = { data?: T; error?: unknown; response: Response };

export type Subject = 'category' | 'type' | 'tag';

const NAME_TAKEN = 'urn:hippo:problem:name-taken';
/** A 503 the server itself answers: the analysis service is down, nothing was done (item-fiche). */
const ANALYSIS_UNAVAILABLE = 'urn:hippo:problem:analysis-unavailable';
const GATEWAY = new Set([502, 503, 504]);

function problemOf(error: unknown): { type: string | null; detail: string | null } {
  if (typeof error !== 'object' || error === null) {
    return { type: null, detail: null };
  }
  const { type, detail } = error as { type?: unknown; detail?: unknown };
  return {
    type: typeof type === 'string' ? type : null,
    detail: typeof detail === 'string' && detail.trim() !== '' ? detail : null,
  };
}

/** The outcome of an answer. A body that is not JSON keeps its status only. */
export function outcomeOf<T>(answer: ClientAnswer<T>): WriteOutcome<T> {
  const { status } = answer.response;
  if (answer.response.ok) {
    return { kind: 'done', data: answer.data as T };
  }
  if (status === 401) {
    return { kind: 'tokenRefused' };
  }
  if (status === 404) {
    return { kind: 'gone' };
  }
  const problem = problemOf(answer.error);
  if (status === 503 && problem.type === ANALYSIS_UNAVAILABLE) {
    return { kind: 'refused', status, ...problem };
  }
  if (GATEWAY.has(status)) {
    return { kind: 'noAnswer' };
  }
  if (status === 409 && problem.type === NAME_TAKEN) {
    return { kind: 'nameTaken' };
  }
  return { kind: 'refused', status, ...problem };
}

/**
 * The outcome of a request that rejected: the network failed, or the bound aborted it. A success
 * whose body cannot be read rejects too: the write may have happened, the sync after it tells.
 */
export function failureOutcome(_error: unknown): WriteOutcome<never> {
  return { kind: 'noAnswer' };
}

/**
 * The outcome of a creation: a 404 is a refusal like another, from a server that does not know the
 * route yet. There is nothing to be gone, and what was typed is kept.
 */
export function creationOutcome<T>(outcome: WriteOutcome<T>): WriteOutcome<T> {
  return outcome.kind === 'gone'
    ? { kind: 'refused', status: 404, type: null, detail: null }
    : outcome;
}

export type AlertText = { title: string; message?: string };

const gone: Record<Subject, string> = {
  category: "Cette catégorie n'existe plus.",
  type: "Ce type n'existe plus.",
  tag: "Ce tag n'existe plus.",
};

const taken: Record<Subject, string | null> = {
  // Said under the name, in the card of the category.
  category: null,
  type: 'Un autre type porte déjà ce nom.',
  tag: 'Ce tag existe déjà. Pour réunir les deux, fusionne-les.',
};

/** The alert that tells an outcome; null when nothing is said by an alert. */
export function alertOf(outcome: WriteOutcome<unknown>, subject: Subject): AlertText | null {
  switch (outcome.kind) {
    case 'done':
    case 'busy':
      return null;
    case 'nameTaken': {
      const title = taken[subject];
      return title === null ? null : { title };
    }
    case 'gone':
      return { title: gone[subject] };
    case 'tokenRefused':
      return {
        title: 'Accès refusé',
        message: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      };
    case 'noAnswer':
      return {
        title: 'Pas de réseau',
        message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
      };
    case 'refused':
      return {
        title: 'Hippo a refusé',
        message: outcome.detail ?? `Le serveur a refusé ce changement (HTTP ${outcome.status}).`,
      };
  }
}
