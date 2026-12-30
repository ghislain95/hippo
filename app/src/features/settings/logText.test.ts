import type { SyncStateKind } from '@/features/offline/sync';

import { logLine, logTitle } from './logText';

const NOW = Date.parse('2026-12-03T10:00:00+01:00');
const TWO_MINUTES_AGO = NOW - 2 * 60_000;
const line = (kind: SyncStateKind, lastSuccessMs: number | null, items?: number) =>
  logLine({ kind, lastSuccessMs }, items, NOW);

describe('What the copy is worth, in a few words', () => {
  test.each<[SyncStateKind, string]>([
    ['upToDate', 'Tout est à jour'],
    ['syncing', 'Synchronisation en cours'],
    ['resyncing', 'Synchronisation en cours'],
    ['offline', 'Hors ligne'],
    ['tokenRefused', 'Accès refusé'],
    ['failed', 'Synchronisation en échec'],
    ['unavailable', 'Copie locale indisponible'],
    ['never', 'Jamais synchronisé'],
  ])('%s', (kind, title) => {
    expect(logTitle(kind)).toBe(title);
  });
});

describe('What the copy holds', () => {
  test('the number is apart from its words, which it rolls beside', () => {
    expect(line('upToDate', TWO_MINUTES_AGO, 142)).toEqual({
      count: 142,
      words: " éléments sur l'iPhone, il y a 2 min",
      label: "142 éléments sur l'iPhone, il y a 2 min",
    });
  });

  test('one item, and a date that is not today', () => {
    const yesterday = Date.parse('2026-12-02T18:04:00+01:00');
    expect(line('offline', yesterday, 1).label).toBe("1 élément sur l'iPhone, hier à 18:04");
  });

  test('never synced, no date', () => {
    expect(line('never', null, 0).label).toBe("0 élément sur l'iPhone");
  });

  test('until the copy answers, the line has its place', () => {
    expect(line('upToDate', TWO_MINUTES_AGO)).toEqual({
      count: null,
      words: "– éléments sur l'iPhone, il y a 2 min",
      label: "Éléments sur l'iPhone, il y a 2 min : en attente",
    });
  });

  test('a copy that cannot be opened says what to do, not a number', () => {
    expect(line('unavailable', null)).toEqual({
      count: null,
      words: "Ferme puis rouvre l'appli.",
      label: "Ferme puis rouvre l'appli.",
    });
  });
});
