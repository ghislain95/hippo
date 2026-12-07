import type { WriteOutcome } from '@/features/classification/problems';

import { actionAlertOf, itemGone, type NetworkAction } from './actionOutcomes';

const refused = (status: number, slug: string | null, detail: string | null = null) =>
  ({
    kind: 'refused',
    status,
    type: slug === null ? null : `urn:hippo:problem:${slug}`,
    detail,
  }) as const;

describe('actionAlertOf, what a network action of the fiche says (design D14)', () => {
  test.each<[string, NetworkAction, WriteOutcome<unknown>, unknown]>([
    ['a retry done', 'retry', { kind: 'done', data: {} }, null],
    ['an analysis done', 'analyze', { kind: 'done', data: {} }, null],
    ['a deletion done', 'delete', { kind: 'done', data: undefined }, null],
    ['a deletion of an item already gone', 'delete', { kind: 'gone' }, null],
    ['a gesture while another waits', 'analyze', { kind: 'busy' }, null],
    [
      'an analysis already running',
      'analyze',
      refused(409, 'analysis-busy'),
      { title: 'Une analyse est déjà en cours, réessaie plus tard.' },
    ],
    [
      'the budget reached',
      'analyze',
      refused(409, 'budget-exceeded'),
      { title: 'Budget du mois atteint.' },
    ],
    [
      'the analysis service down',
      'analyze',
      refused(503, 'analysis-unavailable'),
      { title: "Service d'analyse indisponible, rien n'a changé." },
    ],
    [
      'another refusal of an analysis, with its detail',
      'analyze',
      refused(409, 'not-ready', "L'élément n'est pas prêt."),
      { title: 'Hippo a refusé', message: "L'élément n'est pas prêt." },
    ],
    [
      'an analysis without answer',
      'analyze',
      { kind: 'noAnswer' },
      {
        title: 'Pas de réponse du serveur',
        message:
          "L'analyse a peut-être eu lieu : la fiche se mettra à jour à la prochaine synchronisation.",
      },
    ],
    [
      'a deletion without answer',
      'delete',
      { kind: 'noAnswer' },
      { title: 'Suppression impossible : serveur injoignable. Réessaie avec le réseau.' },
    ],
    [
      'a retry without answer',
      'retry',
      { kind: 'noAnswer' },
      {
        title: 'Pas de réseau',
        message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
      },
    ],
    [
      'a retry of an item gone',
      'retry',
      { kind: 'gone' },
      { title: "Cet élément n'est plus dans ta bibliothèque." },
    ],
    [
      'a retry refused',
      'retry',
      refused(409, 'not-retryable', 'Rien à relancer.'),
      { title: 'Hippo a refusé', message: 'Rien à relancer.' },
    ],
  ])('%s', (_name, action, outcome, expected) => {
    expect(actionAlertOf(action, outcome)).toEqual(expected);
  });

  test('only a deletion done or already done leaves the item gone', () => {
    expect(itemGone('delete', { kind: 'done', data: undefined })).toBe(true);
    expect(itemGone('delete', { kind: 'gone' })).toBe(true);
    expect(itemGone('delete', { kind: 'noAnswer' })).toBe(false);
    expect(itemGone('retry', { kind: 'gone' })).toBe(false);
  });
});
