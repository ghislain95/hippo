// « Comparé à ta demande » (RG-45, RG-145, RG-158, capture-note design D20, D22): what this fiche and
// others say of the same points, in a table or, too narrow for it, one side under the other. On the
// app's real routes, the copy on a real SQLite; the tools and what is said of them are invented.
import { act, screen } from 'expo-router/testing-library';
import { Dimensions, StyleSheet } from 'react-native';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  aComparison,
  aSearch,
  aWebSupplement,
  type ComparedFiche,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  goBack,
  inTop,
  press,
  screenText,
  styleOf,
  within,
  type AppOptions,
  type Host,
} from '@/testing/renderApp';
import { contrast, tintedCard } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { plainSpaces } from './texts';

const COMPARED = 'Comparé à ta demande';
const ORIGIN = "Écrit par l'IA d'après tes fiches, le 26 décembre 2026";
const OTHER_TITLE = 'Parlotte, dictée vocale';
const PRICE = 'Prix. Ici : 12 € par mois. Parlotte, dictée vocale : ne le dit pas.';
const SIZE = 'Taille. Ici : 40 Mo. Parlotte, dictée vocale : 1,2 Go avec ses modèles.';

const fiche = () => within(inTop('library').getByTestId('fiche-scroll'));
const linesShown = () =>
  screenText(inTop('library').getByTestId('fiche-scroll')).split('\n').map(plainSpaces);
const rowsShown = () =>
  fiche()
    .getAllByTestId('compared-row')
    .map((row) => String(row.props.accessibilityLabel));

const anItemRead = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Installer Fictor',
    read_status: 'read',
    read_progress: 1,
    ...overrides,
  });
const parlotte = () => anItemRead({ title: OTHER_TITLE });
const rows = [
  { aspect: 'Taille', here: '40 Mo', other: '1,2 Go avec ses modèles' },
  { aspect: 'Prix', here: '12 € par mois', other: '' },
];

/** « Installer Fictor » compared with « Parlotte, dictée vocale », and with `more`. */
function compared(more: ComparedFiche[] = [], overrides: Partial<Item> = {}): Item[] {
  const other = parlotte();
  const requests = [aComparison([{ item_id: other.id, rows }, ...more])];
  return [anItemRead({ requests, ...overrides }), other];
}

/** What sets the widths of a line: its own room, then what each of its cells asks for. */
function across(line: Host) {
  const sideways =
    /^(flex.*|gap|columnGap|width|minWidth|maxWidth|(padding|margin)(?!Vertical|Top|Bottom).*|border(Left|Right|Start|End)?Width)$/;
  const [own, ...columns] = [line, ...(line.children as Host[])].map((element) =>
    Object.fromEntries(Object.entries(styleOf(element)).filter(([key]) => sideways.test(key))),
  );
  return { own, columns };
}

const window = Dimensions.get('window');
const drawnAt = (width: number, fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, width, fontScale } }));
/** The iPhone 18 Pro. */
const WIDTH = 402;
/** The largest of the accessibility sizes of iOS. */
const LARGEST = 3.12;

const open = async (
  items: Item[],
  options: AppOptions & { width?: number; scale?: number } = {},
) => {
  const { width = WIDTH, scale = 1, content: _, ...rest } = options;
  const app = await openFiche(items, rest);
  await drawnAt(width, scale);
  return app;
};

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('What the note asked to compare is a table', () => {
  test('A comparison is shown side by side', async () => {
    await open(compared([], { web_supplement: aWebSupplement() }));

    for (const text of [
      COMPARED,
      ORIGIN,
      'Ici',
      OTHER_TITLE,
      'Prix',
      '12 € par mois',
      'Ne le dit pas',
    ]) {
      expect(fiche().getByText(text)).toBeVisible();
    }
    // VoiceOver reads a row at once.
    expect(rowsShown()).toEqual([SIZE, PRICE]);
    for (const row of fiche().getAllByTestId('compared-row')) {
      expect(row.props.accessible).toBe(true);
      expect(styleOf(row).flexDirection).toBe('row');
    }
    // What was asked, then who answered; after « Lu ✓ », before what Hippo found by itself.
    const lines = linesShown();
    const places = ['Lu ✓', COMPARED, '« Parlotte »', ORIGIN, 'Taille', 'Trouvé sur le web'];
    const order = places.map((text) => lines.indexOf(text));
    expect(order).not.toContain(-1);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
    expect(within(fiche().getByTestId('fiche-template')).queryByText(COMPARED)).toBeNull();
  });

  test('it comes after the requested search', async () => {
    const [item, other] = compared();
    await open([{ ...item!, requests: [aSearch(), ...item!.requests] }, other!]);

    const lines = linesShown();
    expect(lines.indexOf('Cherché à ta demande')).toBeGreaterThan(-1);
    expect(lines.indexOf(COMPARED)).toBeGreaterThan(lines.indexOf('Trivio est gratuit.'));
  });

  test('The other fiche opens from the table', async () => {
    await open(compared());

    await press(fiche().getByRole('button', { name: OTHER_TITLE }));

    expect(fiche().getByRole('header', { name: OTHER_TITLE })).toBeVisible();
    await goBack();
    expect(fiche().getByRole('header', { name: 'Installer Fictor' })).toBeVisible();
    expect(fiche().getByText(COMPARED)).toBeVisible();
  });

  test('At the largest text size the rows are stacked', async () => {
    await open(compared(), { scale: LARGEST });

    const [size, price] = fiche()
      .getAllByTestId('compared-row')
      .map((row) => screenText(row).split('\n').map(plainSpaces));
    expect(size).toEqual(['Taille', 'Ici', '40 Mo', OTHER_TITLE, '1,2 Go avec ses modèles']);
    expect(price).toEqual(['Prix', 'Ici', '12 € par mois', OTHER_TITLE, 'Ne le dit pas']);
    expect(rowsShown()).toEqual([SIZE, PRICE]);
    for (const text of within(fiche().getAllByTestId('compared-row')[0]!).getAllByText(/./)) {
      expect(text.props.numberOfLines).toBeUndefined();
    }
    // One way to the other fiche, not one for each row.
    expect(fiche().getAllByRole('button', { name: OTHER_TITLE })).toHaveLength(1);
  });

  test.each([
    ['an iPhone 18 Pro', 402, 1, 'row'],
    ['one of its larger text sizes', 402, 1.118, 'column'],
    ['a large iPhone', 440, 1, 'row'],
    ['a large iPhone at a larger text size', 440, 1.118, 'column'],
    ['the narrowest that holds « automatiquement »', 400, 1, 'row'],
    ['just narrower', 399, 1, 'column'],
    ['a small iPhone', 375, 1, 'column'],
  ])('three columns only where they fit: %s', async (_what, width, scale, expected) => {
    await open(compared(), { width, scale });

    const [row] = fiche().getAllByTestId('compared-row');
    expect(styleOf(row!).flexDirection ?? 'column').toBe(expected);
  });

  // Yoga takes a least width or a padding off before it shares what is left: one on a single cell
  // moves every column of its line.
  test('each title stands over its column', async () => {
    await open(compared());

    const button = fiche().getByRole('button', { name: OTHER_TITLE });
    const [row] = fiche().getAllByTestId('compared-row');
    const header = across(button.parent!);
    expect(header.columns).toHaveLength(3);
    expect(header).toEqual(across(row!));
  });

  test('a line stands above « Retirer », as in the requested search', async () => {
    const [item, other] = compared();
    const second = anItemRead({ title: 'Dicto' });
    const requests = [
      aSearch(),
      aComparison([other!, second].map(({ id }) => ({ item_id: id, rows }))),
    ];
    await open([{ ...item!, requests }, other!, second]);

    const feet = fiche().getAllByRole('button', { name: /^Retirer la / });
    expect(feet).toHaveLength(2);
    for (const button of feet) {
      const foot = button.parent!;
      const blocks = foot.parent!.children as Host[];
      const above = blocks[blocks.indexOf(foot) - 1]!;
      expect(styleOf(above).borderBottomWidth).toBe(StyleSheet.hairlineWidth);
      expect(styleOf(foot).borderTopWidth ?? 0).toBe(0);
    }
    // One line between two tables, not two.
    const [first, last] = fiche()
      .getAllByRole('button', { name: /^(Parlotte|Dicto)/ })
      .map((title) => styleOf(title.parent!.parent!));
    expect(first!.borderBottomWidth).toBe(StyleSheet.hairlineWidth);
    expect(last!.borderTopWidth ?? 0).toBe(0);
  });

  // A long word at a larger size would be cut in two in its column.
  test.each([
    ['in columns, as small as their point', 1, 'caption'],
    ['stacked, larger', LARGEST, 'callout'],
  ] as const)('the sides are written %s', async (_what, scale, size) => {
    await open(compared(), { scale });

    for (const text of ['12 € par mois', '40 Mo', 'Ne le dit pas']) {
      expect(styleOf(fiche().getByText(text)).fontSize).toBe(tokens.textSizes[size]);
    }
  });

  test('A compared fiche the copy does not hold is not shown', async () => {
    const gone = {
      item_id: '01JD9X0000000000000000GONE',
      rows: [{ aspect: 'Licence', here: 'Libre', other: 'Payante' }],
    };
    await open(compared([gone]));

    expect(rowsShown()).toEqual([SIZE, PRICE]);
    expect(fiche().queryByText('Licence')).toBeNull();
  });

  test('a title that changes changes in the table', async () => {
    const [item, other] = compared();
    const app = await open([item!, other!]);

    await app.syncs({ items: [{ ...other!, title: 'Parlotte 3' }] });

    expect(fiche().getByRole('button', { name: 'Parlotte 3' })).toBeVisible();
    expect(fiche().queryByText(OTHER_TITLE)).toBeNull();
  });
});

describe('The block holds the longest comparison', () => {
  /** Three fiches of five rows, each as long as the contract lets it be. */
  function longest(): Item[] {
    const others = ['Parlotte', 'Dicto', 'Trivio'].map((name) =>
      anItemRead({
        title: `${name}, la dictée vocale qui écrit tout ce que tu lui dis hors ligne`,
      }),
    );
    const long = (start: string) => `${start} `.padEnd(149, 'mot ').trimEnd();
    const answered = others.map(({ id }) => ({
      item_id: id,
      rows: Array.from({ length: 5 }, (_, at) => ({
        aspect: `Fonctionnement hors connexion numéro ${at}`,
        here: at === 1 ? '' : long(`Ici ${at}`),
        other: at === 2 ? '' : long(`Là ${at}`),
      })),
    }));
    return [anItemRead({ requests: [aComparison(answered)] }), ...others];
  }

  test.each([
    // A third of the table, far wider than a target: a least width would move it off its column.
    ['in columns', 1, undefined],
    ['stacked', LARGEST, tokens.sizes.target],
  ])(
    'nothing is cut, and every title is large enough to press, %s',
    async (_what, scale, least) => {
      const [item, ...others] = longest();
      await open([item!, ...others], { scale });

      const shown = fiche().getAllByTestId('compared-row');
      expect(shown).toHaveLength(15);
      for (const row of shown) {
        for (const text of within(row).getAllByText(/./)) {
          expect(text.props.numberOfLines).toBeUndefined();
        }
      }
      for (const { title } of others) {
        const { flex, minHeight, minWidth } = StyleSheet.flatten(
          fiche().getByRole('button', { name: title }).props.style,
        );
        expect(Number(minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
        expect(flex).toBe(1);
        expect(minWidth).toBe(least);
      }
      // One « Retirer » for the whole answer.
      expect(screen.getAllByText('Retirer')).toHaveLength(1);
    },
  );

  test.each(['light', 'dark'] as const)(
    'it is violet, not the green of a search, its texts readable, in %s',
    async (scheme) => {
      const [item, other] = compared();
      await open([{ ...item!, requests: [aSearch(), ...item!.requests] }, other!], {
        themeChoice: scheme,
      });

      const groundOf = (key: string) =>
        String(styleOf(fiche().getByTestId(`added-card-${key}`)).backgroundColor);
      const ground = groundOf('comparison');
      const { text, textMuted, accent, surface } = tokens.colors[scheme];
      expect(ground).not.toBe(groundOf('search'));
      expect(ground).not.toBe(surface);
      expect(ground).toBe(tintedCard('Violet', scheme).ground);
      for (const colour of [text, textMuted, accent]) {
        expect(contrast(colour, ground)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
