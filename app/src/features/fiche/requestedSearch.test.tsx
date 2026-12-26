// « Cherché à ta demande » (RG-81, RG-145, RG-158, capture-note design D22): what the note asked to
// search, its answer or where it stands, and what the requests move in the fiche: nothing. On the
// app's real routes, the copy on a real SQLite; the tools, their sites and their sentences are invented.
import { screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking, StyleSheet } from 'react-native';

import { focused } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  aComparison,
  anAnswer,
  aSearch,
  aWebSupplement,
  beforeRequests,
  type Item,
  type NoteRequest,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  ficheProgress,
  inTop,
  layOutFiche,
  layOutSections,
  press,
  screenText,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import { contrast, tintedCard } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { plainSpaces } from './texts';

const SEARCHED = 'Cherché à ta demande';
const COMPARED = 'Comparé à ta demande';
const WEB = 'Trouvé sur le web';
const QUESTION = 'Quelles alternatives à Fictor existent en 2026 ?';
const ORIGIN = "Recherché et écrit par l'IA le 26 décembre 2026";
const SENTENCE = 'Trivio est gratuit.';
const RETRACT = 'Retirer la réponse à ta recherche';

const fiche = () => within(inTop('library').getByTestId('fiche-scroll'));
const linesShown = () =>
  screenText(inTop('library').getByTestId('fiche-scroll')).split('\n').map(plainSpaces);
/** These lines are shown, in this order. */
function expectInOrder(...texts: string[]): void {
  const lines = linesShown();
  const places = texts.map((text) => lines.findIndex((line) => line.startsWith(text)));
  expect(places).not.toContain(-1);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
}

const anAskingItem = (requests: NoteRequest[], overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Installer Fictor',
    user_note: 'cherche les alternatives',
    read_status: 'read',
    read_progress: 1,
    requests,
    ...overrides,
  });

/** A request without answer, begun on 26 December 2026. */
const aStanding = (overrides: Partial<NoteRequest> = {}): NoteRequest =>
  aSearch({ state: 'waiting', state_at: '2026-12-26T09:00:00Z', answer: null, ...overrides });
const FIVE_MINUTES_LATER = '2026-12-26T09:05:00Z';

const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

beforeEach(() => {
  jest.mocked(Linking.openURL).mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('What the note asked to search is answered apart', () => {
  test('An answered search is shown with its question', async () => {
    const item = anAskingItem([aSearch()], {
      note_left_out: 'le bootcamp',
      web_supplement: aWebSupplement(),
    });
    await openFiche([item], offline);

    expect(fiche().getByRole('header', { name: SEARCHED })).toBeVisible();
    for (const text of [QUESTION, ORIGIN, SENTENCE, 'Source : trivio.example']) {
      expect(fiche().getByText(text)).toBeVisible();
    }
    expectInOrder(
      'Laissé de côté à ta demande',
      'Lu ✓',
      SEARCHED,
      QUESTION,
      ORIGIN,
      SENTENCE,
      'Source : trivio.example',
      'Retirer',
      WEB,
    );
    // Apart from the fiche, whose layout gives the end of the reading.
    expect(within(fiche().getByTestId('fiche-template')).queryByText(SEARCHED)).toBeNull();
  });

  test('A site of a requested search opens its page', async () => {
    const sentence = aSearch().answer!.sentences[0]!;
    const answer = anAnswer({
      sentences: [
        sentence,
        {
          text: 'Une page piégée.',
          sources: [{ site: 'mauvais.example', url: 'javascript:alert(1)' }],
        },
      ],
    });
    await openFiche([anAskingItem([aSearch({ answer })])]);

    await press(fiche().getByText('trivio.example'));
    await press(fiche().getByText('mauvais.example'));

    expect(jest.mocked(Linking.openURL).mock.calls).toEqual([['https://trivio.example/prix']]);
    expect(
      fiche().getByRole('link', { name: 'Source : trivio.example, ouvre le navigateur' }),
    ).toBeVisible();
  });

  test('A former answer is shown under its own question', async () => {
    const answer = { ...aSearch().answer!, asked: 'Quel est le prix ?' };
    const asked = 'Quelle est la licence ?';
    await openFiche([anAskingItem([aSearch({ state: 'waiting', asked, answer })])], {
      now: FIVE_MINUTES_LATER,
    });

    expectInOrder(
      SEARCHED,
      'Quel est le prix ?',
      ORIGIN,
      SENTENCE,
      // Of the answer, not of what waits.
      'Retirer',
      asked,
      "Hippo cherche. Réponse dans le quart d'heure.",
    );
  });

  test.each<[string, Item]>([
    ['without request', anAskingItem([])],
    ['of an older server', beforeRequests(anAskingItem([]))],
  ])('an item %s shows its fiche whole, and no block', async (_what, item) => {
    await openFiche([item]);

    expect(fiche().getByTestId('fiche-template')).toBeVisible();
    expect(fiche().getByRole('button', { name: "Ouvrir l'original" })).toBeVisible();
    expect(fiche().queryByText(SEARCHED)).toBeNull();
    expect(fiche().queryByText(COMPARED)).toBeNull();
  });

  // The delta `offline-cache` names it for the copy; the block is here.
  test('An item of an older server has no request', async () => {
    await openFiche([beforeRequests(anAskingItem([aSearch()]))], offline);

    expect(fiche().getByTestId('fiche-template')).toBeVisible();
    expect(fiche().getByText('Note de capture')).toBeVisible();
    expect(fiche().queryByText(SEARCHED)).toBeNull();
    expect(fiche().queryByText(COMPARED)).toBeNull();
  });

  test('an item without fiche shows no request', async () => {
    await openFiche([
      anAskingItem([aSearch()], { fiche: undefined, status: 'failed', read_status: 'to_read' }),
    ]);

    expect(fiche().getByText('Analyse en échec')).toBeVisible();
    expect(fiche().queryByText(SEARCHED)).toBeNull();
  });

  test('a private item shows the answer it has', async () => {
    await openFiche([anAskingItem([aSearch()], { is_private: true })]);

    expect(fiche().getByText(SENTENCE)).toBeVisible();
  });
});

describe('A request without answer says where it stands', () => {
  const opened = (request: NoteRequest, options: Partial<AppOptions> = {}) =>
    openFiche([anAskingItem([request])], { now: FIVE_MINUTES_LATER, ...options });
  const ASKED_OTHERWISE =
    "Cette demande n'a pas pu partir. Tu peux l'écrire autrement dans ta note.";

  test.each<[NoteRequest['kind'], NoteRequest['state'], string]>([
    ['web', 'waiting', "Hippo cherche. Réponse dans le quart d'heure."],
    ['web', 'postponed', 'Budget du mois atteint. Hippo cherchera le 1er janvier.'],
    ['web', 'nothing', 'Rien de sûr trouvé le 26 décembre 2026.'],
    ['web', 'not_sent', ASKED_OTHERWISE],
    ['compare', 'waiting', "Hippo compare. Réponse dans le quart d'heure."],
    ['compare', 'postponed', 'Budget du mois atteint. Hippo comparera le 1er janvier.'],
    ['compare', 'nothing', 'Rien de sûr trouvé le 26 décembre 2026.'],
    ['compare', 'no_fiche', 'Aucune de tes fiches publiques ne parle de « Parlotte ».'],
    ['compare', 'not_sent', ASKED_OTHERWISE],
  ])('Each state has its words (%s, %s)', async (kind, state, sentence) => {
    const asked = kind === 'web' ? QUESTION : 'Parlotte';
    await opened(aStanding({ kind, state, asked }));

    const heading = kind === 'web' ? SEARCHED : COMPARED;
    expect(fiche().getByRole('header', { name: heading })).toBeVisible();
    expect(fiche().getByText(sentence, { normalizer: plainSpaces })).toBeVisible();
    // The words of `no_fiche` are in its sentence.
    const question = kind === 'web' ? [QUESTION] : state === 'no_fiche' ? [] : ['« Parlotte »'];
    expectInOrder('Lu ✓', heading, ...question, sentence, 'Note de capture');
    expect(fiche().queryByText(kind === 'web' ? COMPARED : SEARCHED)).toBeNull();
  });

  test('A request that waits for long does not promise a quarter of an hour', async () => {
    await opened(aStanding(), { ...offline, now: '2026-12-26T09:31:00Z' });

    expect(fiche().getByText('Hippo cherche. La réponse arrivera dès que possible.')).toBeVisible();
    expect(fiche().queryByText(/quart d'heure/)).toBeNull();
  });

  test('A postponed request promises no date once its month has come', async () => {
    await opened(aStanding({ state: 'postponed' }), { ...offline, now: '2027-01-01T08:00:00Z' });

    expect(fiche().getByText('Hippo cherche. La réponse arrivera dès que possible.')).toBeVisible();
    expect(fiche().queryByText(/Budget du mois/)).toBeNull();
  });

  test('a fiche left open no longer promises it either', async () => {
    await opened(aStanding(), offline);
    expect(fiche().getByText(/quart d'heure/)).toBeVisible();

    // Drawn again between the two: jest lets the clock be read once in each.
    await settle(26 * 60_000);
    await settle(60_000);

    expect(fiche().getByText('Hippo cherche. La réponse arrivera dès que possible.')).toBeVisible();
  });
});

describe('The requests move nothing in the fiche', () => {
  test('An answer that comes while reading moves nothing', async () => {
    const item = anAskingItem([aStanding()], { read_status: 'in_progress', read_progress: 0.1 });
    const app = await openFiche([item], {
      now: FIVE_MINUTES_LATER,
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok(item);
      },
    });
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(1_100);
    await settle(5_000);
    const recorded = app.writes.requests.map((request) => request.body);
    expect(recorded).toEqual([{ read_progress: 0.5 }]);
    scrollCommands();
    jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    expect(fiche().getByText(/^Hippo cherche/)).toBeVisible();

    await app.syncs({ items: [{ ...item, read_progress: 0.5, requests: [aSearch()] }] });

    expect(fiche().getByText(SENTENCE)).toBeVisible();
    expect(fiche().queryByText(/^Hippo cherche/)).toBeNull();
    expect(within(fiche().getByTestId('fiche-template')).queryByText(SEARCHED)).toBeNull();
    expect(ficheProgress()).toBe(50);
    expect(scrollCommands()).toEqual([]);
    expect(jest.mocked(AccessibilityInfo.announceForAccessibility)).not.toHaveBeenCalled();
    expect(fiche().queryByText('Lu ✓')).toBeNull();
    await settle(5_000);
    expect(app.writes.requests.map((request) => request.body)).toEqual(recorded);
  });
});

describe('The table of contents lists what the fiche really shows', () => {
  test('The requests have their lines', async () => {
    const sections = ['Un', 'Deux', 'Trois'].map((heading) => ({
      heading,
      body: `Le texte de ${heading}.`,
    }));
    const item = anAskingItem([aSearch(), aComparison([], { state: 'waiting', answer: null })], {
      fiche: { ...genericExample(), sections },
      web_supplement: aWebSupplement(),
    });
    await openFiche([item]);
    await layOutFiche({ templateBottom: 3_000, templateTop: 300 });
    await layOutSections(
      { search: 3_100, comparison: 3_500, web: 3_800 },
      { contentHeight: 6_000 },
    );
    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    const rows = () =>
      within(screen.getByTestId('contents-scroll')).getAllByRole('button', { name: /./ });
    const titles = rows().map((row) => String(row.props.accessibilityLabel));
    expect(titles.at(-5)).toMatch(/^Trois, /);
    expect(titles.slice(-4)).toEqual([SEARCHED, COMPARED, WEB, 'Note de capture']);
    scrollCommands();
    focused();

    await press(rows().at(-3)!);
    await settle(1_000);

    expect(scrollCommands()).toEqual([expect.objectContaining({ y: 3_500 - 8 })]);
    expect(focused()).toEqual([COMPARED]);
  });
});

describe('The block holds the longest answer', () => {
  test('nothing is cut, and every control is large enough', async () => {
    const host = (letter: string) => `${`${letter.repeat(61)}.`.repeat(4)}ex`.padStart(253, letter);
    const hosts = ['a', 'b', 'c'].map(host);
    const asked = 'Quelle alternative libre à Fictor '.repeat(6).slice(0, 199) + '?';
    const sentences = Array.from({ length: 6 }, (_, index) => ({
      text: `${index + 1} `.padEnd(299, 'mot ') + '.',
      sources: hosts.map((site) => ({ site, url: `https://${site}/${index}` })),
    }));
    await openFiche([anAskingItem([aSearch({ answer: anAnswer({ asked, sentences }) })])]);

    for (const text of [asked, ORIGIN, ...sentences.map((sentence) => sentence.text)]) {
      const shown = fiche().getByText(text.replaceAll(/\s+/g, ' ').trim());
      expect(shown.props.numberOfLines).toBeUndefined();
    }
    const controls = [
      ...fiche().getAllByRole('link', { name: /^Source : / }),
      fiche().getByRole('button', { name: RETRACT }),
    ];
    expect(controls).toHaveLength(19);
    for (const control of controls) {
      const { minHeight, minWidth, maxWidth } = StyleSheet.flatten(control.props.style);
      expect(Number(minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(Number(minWidth)).toBeGreaterThanOrEqual(tokens.sizes.target);
      expect(maxWidth).toBe('100%');
    }
  });

  test.each(['light', 'dark'] as const)(
    'it is green, its texts readable, in %s',
    async (scheme) => {
      await openFiche([anAskingItem([aSearch()])], { themeChoice: scheme });

      const ground = String(styleOf(fiche().getByTestId('added-card-search')).backgroundColor);
      const { text, textMuted, accent, danger, surface } = tokens.colors[scheme];
      expect(ground).toBe(tintedCard('Vert', scheme).ground);
      expect(ground).not.toBe(surface);
      for (const colour of [text, textMuted, accent, danger]) {
        expect(contrast(colour, ground)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
