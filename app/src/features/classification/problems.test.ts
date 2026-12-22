import { alertOf, creationOutcome, failureOutcome, outcomeOf, type WriteOutcome } from './problems';

function answer(status: number, body?: unknown, contentType = 'application/problem+json') {
  const response = new Response(
    body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
    { status, headers: { 'Content-Type': contentType } },
  );
  // The shape openapi-fetch answers: `data` when ok, else `error` parsed as JSON when it can.
  return response.ok ? { data: body, response } : { error: body, response };
}

const problem = (status: number, type: string, detail?: string) => ({
  type,
  title: 'Problem',
  status,
  ...(detail === undefined ? {} : { detail }),
});

describe('outcomeOf', () => {
  test.each<[string, ReturnType<typeof answer>, WriteOutcome<unknown>]>([
    ['200 with its body', answer(200, { id: 7 }), { kind: 'done', data: { id: 7 } }],
    ['201 with its body', answer(201, { id: 8 }), { kind: 'done', data: { id: 8 } }],
    ['204 without a body', answer(204), { kind: 'done', data: undefined }],
    [
      '409 name-taken',
      answer(409, problem(409, 'urn:hippo:problem:name-taken', 'Ce nom est pris.')),
      { kind: 'nameTaken' },
    ],
    ['404', answer(404, problem(404, 'about:blank')), { kind: 'gone' }],
    ['401', answer(401, problem(401, 'about:blank')), { kind: 'tokenRefused' }],
    ['502', answer(502, '<html>Bad gateway</html>'), { kind: 'noAnswer' }],
    ['503', answer(503, problem(503, 'about:blank')), { kind: 'noAnswer' }],
    [
      '503 analysis-unavailable, said by the server',
      answer(503, problem(503, 'urn:hippo:problem:analysis-unavailable', 'Down.')),
      {
        kind: 'refused',
        status: 503,
        type: 'urn:hippo:problem:analysis-unavailable',
        detail: 'Down.',
      },
    ],
    ['504', answer(504), { kind: 'noAnswer' }],
    [
      '409 category-not-empty with its detail',
      answer(
        409,
        problem(
          409,
          'urn:hippo:problem:category-not-empty',
          'Seule une catégorie sans élément ni sous-catégorie peut être supprimée.',
        ),
      ),
      {
        kind: 'refused',
        status: 409,
        type: 'urn:hippo:problem:category-not-empty',
        detail: 'Seule une catégorie sans élément ni sous-catégorie peut être supprimée.',
      },
    ],
    [
      '400 without detail',
      answer(400, problem(400, 'about:blank')),
      { kind: 'refused', status: 400, type: 'about:blank', detail: null },
    ],
    [
      '500 with a body that is not JSON',
      answer(500, '<html>Erreur</html>', 'text/html'),
      { kind: 'refused', status: 500, type: null, detail: null },
    ],
    [
      '409 of another type is not a taken name',
      answer(409, problem(409, 'urn:hippo:problem:type-not-empty', 'Seul un type sans élément.')),
      {
        kind: 'refused',
        status: 409,
        type: 'urn:hippo:problem:type-not-empty',
        detail: 'Seul un type sans élément.',
      },
    ],
  ])('%s', (_name, given, expected) => {
    expect(outcomeOf(given)).toEqual(expected);
  });
});

describe('creationOutcome', () => {
  test('a creation has nothing to be gone: its 404 is a refusal like another', () => {
    expect(creationOutcome({ kind: 'gone' })).toEqual({
      kind: 'refused',
      status: 404,
      type: null,
      detail: null,
    });
    expect(creationOutcome({ kind: 'nameTaken' })).toEqual({ kind: 'nameTaken' });
  });
});

describe('failureOutcome', () => {
  test.each([
    ['a network failure', new TypeError('Network request failed')],
    ['an abort by the 15 s bound', Object.assign(new Error('Aborted'), { name: 'AbortError' })],
  ])('%s is no answer', (_name, error) => {
    expect(failureOutcome(error)).toEqual({ kind: 'noAnswer' });
  });
});

describe('alertOf', () => {
  test.each<[string, WriteOutcome<unknown>, 'category' | 'type' | 'tag', unknown]>([
    ['done', { kind: 'done', data: undefined }, 'category', null],
    ['busy', { kind: 'busy' }, 'category', null],
    ['a taken category name, said under its field', { kind: 'nameTaken' }, 'category', null],
    [
      'a taken tag name',
      { kind: 'nameTaken' },
      'tag',
      { title: 'Ce tag existe déjà. Pour réunir les deux, fusionne-les.' },
    ],
    [
      'a taken type name',
      { kind: 'nameTaken' },
      'type',
      { title: 'Un autre type porte déjà ce nom.' },
    ],
    ['a category gone', { kind: 'gone' }, 'category', { title: "Cette catégorie n'existe plus." }],
    ['a type gone', { kind: 'gone' }, 'type', { title: "Ce type n'existe plus." }],
    ['a tag gone', { kind: 'gone' }, 'tag', { title: "Ce tag n'existe plus." }],
    [
      'a refused token',
      { kind: 'tokenRefused' },
      'tag',
      {
        title: 'Accès refusé',
        message: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      },
    ],
    [
      'no answer',
      { kind: 'noAnswer' },
      'category',
      {
        title: 'Pas de réseau',
        message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
      },
    ],
    [
      'a refusal with its detail',
      { kind: 'refused', status: 409, type: 'urn:hippo:problem:x', detail: 'Refusé tel quel.' },
      'category',
      { title: 'Hippo a refusé', message: 'Refusé tel quel.' },
    ],
    [
      'a refusal without detail',
      { kind: 'refused', status: 400, type: 'about:blank', detail: null },
      'tag',
      { title: 'Hippo a refusé', message: 'Le serveur a refusé ce changement (HTTP 400).' },
    ],
  ])('%s', (_name, outcome, subject, expected) => {
    expect(alertOf(outcome, subject)).toEqual(expected);
  });
});
