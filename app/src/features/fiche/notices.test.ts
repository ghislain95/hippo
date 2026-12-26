import { anAsset, anItem, genericFiche, type Item } from '@/features/offline/__fixtures__/builders';

import { analysisStateOf, noticesOf } from './notices';
import { NO_BREAK_SPACE } from './texts';

const fiche = genericFiche('Résumé.');
const analysed = (overrides: Partial<Item> = {}) =>
  anItem({ status: 'analyzed', fiche, content_ok: true, ...overrides });
const withoutFiche = (overrides: Partial<Item> = {}) =>
  anItem({ fiche: undefined, content_ok: null, ...overrides });

const titles = (item: Item) => noticesOf(item).map((notice) => [notice.title, ...notice.lines]);

describe('noticesOf, the notices above a fiche (design D11)', () => {
  test('an analysed item with a complete content has none', () => {
    expect(noticesOf(analysed())).toEqual([]);
  });

  test('a private item with a fiche says it is never sent', () => {
    expect(titles(analysed({ is_private: true }))).toEqual([["Privé · jamais envoyé à l'IA"]]);
  });

  test('a partial content is said with its reason, else without', () => {
    expect(
      titles(analysed({ content_ok: false, content_issue: "Seule l'introduction était lisible." })),
    ).toEqual([
      ['Contenu partiel', "Seule l'introduction était lisible.", "Ouvre l'original pour la suite."],
    ]);
    expect(titles(analysed({ content_ok: false, content_issue: null }))).toEqual([
      ['Contenu partiel', "Ouvre l'original pour la suite."],
    ]);
  });

  describe('a partial post of Reddit', () => {
    const hint = "Ouvre l'original pour la suite.";
    const advice = `Hippo ne lit pas Reddit${NO_BREAK_SPACE}: partage une capture d'écran de la publication pour une fiche plus complète.`;
    const partial = {
      site_name: 'Reddit · r/example',
      extraction_mode: 'fallback',
      content_ok: false,
    } as const;

    test('advises a screenshot last, with a reason or without', () => {
      expect(titles(analysed({ ...partial, content_issue: 'Texte absent.' }))).toEqual([
        ['Contenu partiel', 'Texte absent.', hint, advice],
      ]);
      expect(titles(analysed({ ...partial, content_issue: null }))).toEqual([
        ['Contenu partiel', hint, advice],
      ]);
    });

    test('written from its preview says that Hippo has nothing else', () => {
      const ofPreview = `Hippo n'a que l'aperçu de cette publication${NO_BREAK_SPACE}: partage une capture d'écran pour une fiche plus complète.`;
      const analysedAfter = (created_at: string) => (overrides: Partial<Item>) => {
        const assets = [anAsset('P1', { created_at })];
        const post = { ...partial, content_issue: null, analyzed_at: '2026-11-20T03:00:00Z' };
        return titles(analysed({ ...post, assets, ...overrides }))[0];
      };
      const read = analysedAfter('2026-11-19T20:00:00Z');
      const unread = analysedAfter('2026-11-20T20:00:00Z');
      for (const status of ['analyzed', 'extracted', 'failed'] as const) {
        expect(read({ status })).toEqual(['Contenu partiel', hint, ofPreview]);
        expect(unread({ status })).toEqual(['Contenu partiel', hint, advice]);
      }
      // Captured before RG-154: told by its preview, once it was read.
      expect(read({ site_name: 'www.reddit.com' })).toEqual(['Contenu partiel', hint, ofPreview]);
      expect(unread({ site_name: 'www.reddit.com' })).toEqual(['Contenu partiel', hint]);
      // A captured image is no preview.
      const image = { kind: 'image', url: null, site_name: null, extraction_mode: 'none' } as const;
      expect(read(image)).toEqual(['Contenu partiel', hint]);
    });

    test.each<[string, Partial<Item>]>([
      ['read whole', { extraction_mode: 'full' }],
      ['whose page was asked, before RG-154', { site_name: 'www.reddit.com' }],
      ['without site', { site_name: null }],
    ])('is not one %s: no advice', (_name, overrides) => {
      expect(titles(analysed({ ...partial, content_issue: null, ...overrides }))).toEqual([
        ['Contenu partiel', hint],
      ]);
    });

    test('whose content is enough has no notice', () => {
      expect(noticesOf(analysed({ ...partial, content_ok: true }))).toEqual([]);
    });
  });

  test('a truncated content is said', () => {
    expect(titles(analysed({ content_truncated: true }))).toEqual([
      ['Contenu tronqué', "La page était trop longue : sa fin n'a pas été lue."],
    ]);
  });

  test.each(['extracted', 'submitted'] as const)(
    'a fiche whose new analysis is %s says it stays until then',
    (status) => {
      expect(titles(analysed({ status }))).toEqual([
        ['Réanalyse prévue cette nuit', 'Cette fiche reste affichée jusque-là.'],
      ]);
    },
  );

  test('a private fiche waiting for nothing says no reanalysis', () => {
    expect(titles(analysed({ status: 'extracted', is_private: true }))).toEqual([
      ["Privé · jamais envoyé à l'IA"],
    ]);
  });

  test('the notices come in their order: private, partial, truncated', () => {
    expect(
      noticesOf(analysed({ is_private: true, content_ok: false, content_truncated: true })).map(
        (notice) => notice.key,
      ),
    ).toEqual(['private', 'partial', 'truncated']);
    expect(
      noticesOf(analysed({ status: 'submitted', content_truncated: true })).map(
        (notice) => notice.key,
      ),
    ).toEqual(['truncated', 'reanalysis']);
  });

  test('an item without fiche has no notice of a fiche', () => {
    expect(noticesOf(withoutFiche({ is_private: true, status: 'queued' }))).toEqual([]);
  });
});

describe('analysisStateOf, the state of an item without fiche or failed (design D11)', () => {
  const online = { offline: false };

  test('an analysed item with a fiche has none', () => {
    expect(analysisStateOf(analysed(), online)).toBeNull();
  });

  test.each([
    ['queued', 'Lecture de la page en cours…', []],
    ['submitted', 'Analyse en cours cette nuit', []],
  ] as const)('an item without fiche at %s says why', (status, title, lines) => {
    expect(analysisStateOf(withoutFiche({ status }), online)).toEqual({
      key: status,
      title,
      lines,
      actions: [],
    });
  });

  test.each([false, true])('an item that waits can be analysed now, offline: %s', (offline) => {
    expect(analysisStateOf(withoutFiche({ status: 'extracted' }), { offline })).toEqual({
      key: 'extracted',
      title: 'Fiche prévue cette nuit',
      lines: ['Hippo analyse les éléments capturés pendant la nuit.'],
      actions: [
        {
          key: 'analyze',
          title: 'Analyser maintenant · plein tarif',
          disabled: offline,
          note: offline ? 'Disponible avec le réseau' : null,
        },
      ],
    });
  });

  test.each(['queued', 'extracted'] as const)(
    'a link-only item at %s says why it has none, private or not',
    (status) => {
      for (const isPrivate of [false, true]) {
        const item = withoutFiche({ status, link_only: true, is_private: isPrivate });
        expect(analysisStateOf(item, online)).toEqual({
          key: 'linkOnly',
          title: 'Pas de fiche',
          lines: [
            "Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés.",
          ],
          actions: [],
        });
      }
    },
  );

  test.each(['queued', 'extracted', 'failed'] as const)(
    'a private item without fiche at %s says it will have none',
    (status) => {
      expect(analysisStateOf(withoutFiche({ status, is_private: true }), online)).toEqual({
        key: 'private',
        title: "Privé · jamais envoyé à l'IA",
        lines: ["Cet élément n'aura pas de fiche : il reste lisible et cherchable."],
        actions: [],
      });
    },
  );

  test.each([
    ['too_long', 'Fiche trop longue'],
    ['invalid_response', "Réponse de l'IA refusée"],
    ['request_errored', "Erreur du service d'analyse"],
    ['storage_failed', 'Enregistrement impossible'],
  ] as const)('a failed item says its reason %s, with its two buttons', (error, reason) => {
    expect(analysisStateOf(withoutFiche({ status: 'failed', last_error: error }), online)).toEqual({
      key: 'failed',
      title: 'Analyse en échec',
      lines: [reason],
      actions: [
        { key: 'retry', title: 'Relancer cette nuit', disabled: false, note: null },
        { key: 'analyze', title: 'Analyser maintenant · plein tarif', disabled: false, note: null },
      ],
    });
  });

  test('a failed item without reason says only that it failed', () => {
    expect(
      analysisStateOf(withoutFiche({ status: 'failed', last_error: null }), online)?.lines,
    ).toEqual([]);
  });

  test('offline the buttons of a failed item wait for the network', () => {
    expect(
      analysisStateOf(withoutFiche({ status: 'failed', last_error: 'too_long' }), {
        offline: true,
      })?.actions,
    ).toEqual([
      {
        key: 'retry',
        title: 'Relancer cette nuit',
        disabled: true,
        note: 'Disponible avec le réseau',
      },
      {
        key: 'analyze',
        title: 'Analyser maintenant · plein tarif',
        disabled: true,
        note: 'Disponible avec le réseau',
      },
    ]);
  });

  test('a failed item that kept its fiche says it failed, with its buttons', () => {
    const state = analysisStateOf(
      analysed({ status: 'failed', last_error: 'request_errored' }),
      online,
    );
    expect(state?.title).toBe('Analyse en échec');
    expect(state?.actions.map((action) => action.key)).toEqual(['retry', 'analyze']);
  });

  test('a private failed item that kept its fiche offers neither button', () => {
    expect(
      analysisStateOf(
        analysed({ status: 'failed', last_error: 'too_long', is_private: true }),
        online,
      ),
    ).toEqual({
      key: 'failed',
      title: 'Analyse en échec',
      lines: ['Fiche trop longue'],
      actions: [],
    });
  });
});
