import type { WriteOutcome } from '@/features/classification/problems';

import { alertFor, lookupFailure, retryFailure } from './problems';

const refused = (slug: string, detail: string | null = null): WriteOutcome<never> => ({
  kind: 'refused',
  status: 409,
  type: `urn:hippo:problem:${slug}`,
  detail,
});

describe('alertFor', () => {
  test('what is gone is named, what is refused is said in the words of the server', () => {
    expect(alertFor({ kind: 'gone' }, 'topic')?.title).toBe("Ce thème n'existe plus.");
    expect(alertFor({ kind: 'gone' }, 'feed')?.title).toBe("Cette source n'existe plus.");
    expect(alertFor({ kind: 'gone' }, 'link')?.title).toBe(
      "Ce thème ou cette source n'existe plus.",
    );
    expect(alertFor(refused('news-limit', 'La veille suit 20 thèmes.'), 'topic')?.message).toBe(
      'La veille suit 20 thèmes.',
    );
    expect(alertFor({ kind: 'noAnswer' }, 'feed')?.title).toBe('Pas de réseau');
    expect(alertFor({ kind: 'done', data: null }, 'feed')).toBeNull();
    // Said by the notice at the bottom of the screen.
    expect(alertFor({ kind: 'busy' }, 'feed')).toBeNull();
  });
});

describe('lookupFailure', () => {
  test('each failure has its own sentence', () => {
    const failures = [
      refused('no-feed'),
      refused('site-unreachable'),
      refused('address-not-public'),
      refused('invalid-url'),
      { kind: 'noAnswer' } as const,
    ].map(lookupFailure);

    expect(new Set(failures.map(({ title }) => title)).size).toBe(5);
    expect(failures[0]?.text).toMatch(/adresse de son flux, colle-la/);
  });

  test('another refusal is said as the server does', () => {
    expect(lookupFailure(refused('later', 'Demain.'))).toEqual({
      title: 'Hippo a refusé',
      text: 'Demain.',
    });
    expect(lookupFailure({ kind: 'tokenRefused' }).title).toBe('Accès refusé');
    expect(lookupFailure({ kind: 'gone' }).title).toBe('Recherche impossible');
  });
});

describe('retryFailure', () => {
  test('a site that still fails is said on the page, the rest by an alert', () => {
    expect(retryFailure(refused('site-unreachable'))).toBe('Le site ne répond toujours pas.');
    expect(retryFailure(refused('no-feed'))).toBe("L'adresse ne donne toujours pas de flux.");
    expect(retryFailure({ kind: 'noAnswer' })).toBeNull();
    expect(retryFailure(refused('address-not-public'))).toBeNull();
  });
});
