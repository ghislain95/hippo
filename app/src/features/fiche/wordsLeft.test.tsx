// What the user wrote on a former fiche, under « Noté par toi » (RG-165), and how much of a fiche is theirs
// (RG-145, fiche-passages design D11), on the app's real routes.
import { screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { ANALYZED_AT, plain, recipeExample, tipExample } from '@/features/fiche/__fixtures__/fiche';
import {
  annotations,
  fieldOf,
  focusedActions,
  marks,
  openPassages,
  passagesWritten,
  recordsWritten,
  removedLines,
  template,
  touch,
  typeIn,
} from '@/features/fiche/__fixtures__/passageChange';
import {
  button,
  layer,
  mine,
  MINE,
  settleLayer,
  titleShown,
} from '@/features/fiche/__fixtures__/titleChange';
import { AROUND } from '@/features/fiche/editing/LiftedPassage';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { Passage } from '@/features/offline/passages';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  chooseFromMenu,
  press,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { resetSettings } from '@/testing/settings';

const hidden = { includeHiddenElements: true };
const AT = { analyzed_at: ANALYZED_AT };
const LATER = '2026-12-02T03:00:00Z';
const STEPS = tipExample().steps;
const step = (index: number) => ({ path: `steps/${index}`, text: STEPS[index]! });
const change = (kind: Passage['change']) => ({ change: kind });

const cards = () => screen.queryAllByTestId('words-left', hidden);
const card = (text: string | RegExp) =>
  cards().find((each) => within(each).queryByText(text, hidden) !== null)!;
const texts = (index: number) =>
  within(cards()[index]!)
    .getAllByText(/./, hidden)
    .map((node) => textOf(node).replace(/\s/g, ' '));
const origin = () => textOf(screen.getByTestId('fiche-origin', hidden)).replace(/\s/g, ' ');
const toast = () => within(screen.getByTestId('toast'));

/** One of each, the four of design D1. */
const four = () => [
  aPassage(AT, step(0), 'Tiédir.'),
  aPassage(AT, step(1), 'Trop long.', change('annotated')),
  aPassage(AT, step(1), 'Attendre.', change('added')),
  aPassage(AT, step(2), null, change('removed')),
];

beforeEach(async () => {
  resetSettings();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('What the user wrote on a former fiche', () => {
  test('The words go down after a reanalysis', async () => {
    const app = await openPassages(tipExample(), { ...mine, passages: four() });
    expect(cards()).toEqual([]);
    expect(marks()).toHaveLength(1);

    await app.syncs({
      items: [{ ...app.item, analyzed_at: LATER, fiche: { ...tipExample(), steps: ['Une.'] } }],
    });

    expect(titleShown()).toBe(MINE);
    expect(marks()).toEqual([]);
    expect(annotations()).toEqual([]);
    expect(removedLines()).toEqual([]);
    expect(template().queryByTestId('margin-stroke', hidden)).toBeNull();
    expect(cards()).toHaveLength(3);
    expect(texts(0)).toEqual([`À la place de : ${plain(STEPS[0]!)}`, 'Tiédir.']);
    expect(texts(1)).toEqual([`À propos de : ${plain(STEPS[1]!)}`, 'Trop long.']);
    expect(texts(2)).toEqual(['Ajouté par toi', 'Attendre.']);
    // The card of the words, once lifted, leaves the caption over them whole.
    expect(Number(styleOf(cards()[0]!).gap)).toBeGreaterThan(AROUND.y + 2);
    // After what was there already.
    const below = within(screen.getByTestId('fiche-scroll')).getAllByText(
      /^(Noté par toi|＋ Ajouter une annotation|Tiédir\.)$/,
      hidden,
    );
    expect(below.map((node) => textOf(node))).toEqual([
      'Noté par toi',
      '＋ Ajouter une annotation',
      'Tiédir.',
    ]);
  });

  test('a long quote takes three lines at most, whole for VoiceOver', async () => {
    const long = 'Une très longue étape. '.repeat(30).trim();
    await openPassages(tipExample(), {
      passages: [aPassage({ analyzed_at: LATER }, { path: 'steps/0', text: long }, 'Court.')],
    });
    const quote = within(cards()[0]!).getByText(/^À la place de/);
    expect(quote.props.numberOfLines).toBe(3);
    expect(quote.props.accessibilityLabel ?? textOf(quote)).toContain(long);
  });

  test('Words of a former fiche are changed, then deleted', async () => {
    const app = await openPassages(tipExample(), {
      analyzed_at: LATER,
      passages: [aPassage(AT, step(0), 'Tiédir.')],
    });
    await press(within(card('Tiédir.')).getByText('Tiédir.'));
    expect(within(layer()!).getByRole('button', { name: 'Supprimer' })).toBeVisible();
    for (const name of ['Annoter', 'Ajouter', 'Retirer', 'Remettre']) {
      expect(within(layer()!).queryByRole('button', { name })).toBeNull();
    }
    await press(button('Modifier'));
    expect(fieldOf()!.props.value).toBe('Tiédir.');
    await typeIn('Chauffer.');
    await press(button("C'est bon"));
    await settleLayer();
    expect(card('Chauffer.')).toBeTruthy();
    // On the analysis it was written on: it stays where it is.
    expect(await recordsWritten(app)).toMatchObject([
      { change: 'changed', analyzed_at: ANALYZED_AT, path: 'steps/0', text: 'Chauffer.' },
    ]);
    const [written] = await passagesWritten(app);

    await press(within(card('Chauffer.')).getByText('Chauffer.'));
    await press(button('Supprimer'));
    await settleLayer();
    expect(cards()).toEqual([]);
    expect(toast().getByText('Passage supprimé.')).toBeVisible();
    await press(toast().getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(card('Chauffer.')).toBeTruthy();
    expect(await passagesWritten(app)).toEqual([written]);
  });

  test('VoiceOver has its two actions', async () => {
    await openPassages(tipExample(), {
      analyzed_at: LATER,
      passages: [aPassage(AT, step(1), 'Trop long.', change('annotated'))],
    });
    const [touched] = cards();
    expect(touched!.props.accessibilityLabel).toBe(`À propos de : ${plain(STEPS[1]!)}, Trop long.`);
    expect(actionsOf(touched!)).toEqual(['Modifier', 'Supprimer']);
    await chooseAction(touched!, 'Modifier');
    expect(fieldOf('Annotation')!.props.value).toBe('Trop long.');
  });

  test('one deleted by VoiceOver, it goes to the next card, then to the title', async () => {
    await openPassages(tipExample(), {
      analyzed_at: LATER,
      passages: [aPassage(AT, step(0), 'Un.'), aPassage(AT, step(1), 'Deux.')],
    });
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await chooseAction(card('Un.'), 'Supprimer');
    await settle();
    expect(focusedActions()).toBe(card('Deux.').props.accessibilityActions);
    await chooseAction(card('Deux.'), 'Supprimer');
    await settle();
    expect(cards()).toEqual([]);
    const [view] = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.at(-1)!;
    expect((view as unknown as { props: { children: unknown } }).props.children).toBe(
      'Noté par toi',
    );
  });

  test('an ingredient keeps its two fields there', async () => {
    const pasta = { path: 'ingredients/0', text: 'spaghetti', quantity: '200 g' };
    await openPassages(recipeExample(), {
      analyzed_at: LATER,
      passages: [aPassage(AT, pasta, 'linguine', { quantity: '250 g' })],
    });
    expect(texts(0)[0]).toBe('À la place de : 200 g spaghetti');
    await press(within(cards()[0]!).getByText('250 g linguine'));
    await press(button('Modifier'));
    expect(fieldOf('Quantité')!.props.value).toBe('250 g');
    expect(fieldOf('Ingrédient')!.props.value).toBe('linguine');
  });

  test('Two versions of one passage are both kept', async () => {
    const two = [aPassage(AT, step(0), 'La première.'), aPassage(AT, step(0), 'La dernière.')];
    await openPassages(tipExample(), { passages: two });
    expect(template().getByText('La dernière.')).toBeVisible();
    expect(cards()).toHaveLength(1);
    expect(card('La première.')).toBeTruthy();
  });

  test.each([
    ['of an unknown format', { template: 'podcast', idea: 'Un épisode.' }],
    ['whose shape is not the one of its format', { ...tipExample(), materials: 'Du vinaigre.' }],
  ])('A fiche that cannot be drawn keeps the words (%s)', async (_, fiche) => {
    await openPassages(fiche, { passages: four() });
    expect(cards()).toHaveLength(3);
    for (const text of ['Tiédir.', 'Trop long.', 'Attendre.']) {
      expect(card(text)).toBeTruthy();
    }
    expect(origin()).not.toContain('de toi');
  });

  test('an annotation on a removed passage waits there', async () => {
    await openPassages(tipExample(), {
      passages: [aPassage(AT, step(0), 'Trop chaud.', change('annotated'))],
    });
    await touch(plain(STEPS[0]!));
    await press(button('Retirer'));
    await settleLayer();
    expect(card('Trop chaud.')).toBeTruthy();
    await press(within(removedLines()[0]!).getByRole('button', { name: 'Remettre' }));
    await settle();
    expect(cards()).toEqual([]);
    expect(annotations()).toHaveLength(1);
  });
});

describe('The fiche says how much of it is from its user', () => {
  /** One both changed and annotated, one added and one removed. */
  const two = () => [
    aPassage(AT, step(0), 'Tiédir.'),
    aPassage(AT, step(0), 'Trop chaud.', change('annotated')),
    aPassage(AT, step(1), 'Attendre.', change('added')),
    aPassage(AT, step(2), null, change('removed')),
  ];

  test('The line counts the passages of the user', async () => {
    const link = { kind: 'link', url: 'https://exemple.fr/four' } as const;
    await openPassages(tipExample(), { ...link, passages: two() });
    expect(origin()).toBe("Écrit par l'IA d'après la page · 2 passages de toi");
    await tearDown();

    await openPassages(tipExample(), { ...link, passages: two().slice(1, 2) });
    expect(origin()).toBe("Écrit par l'IA d'après la page · 1 passage de toi");
    await tearDown();

    // Neither what was removed nor what went down.
    await openPassages(tipExample(), {
      ...link,
      passages: [two()[3]!, aPassage({ analyzed_at: LATER }, step(0), 'Tiédir.')],
    });
    expect(origin()).toBe("Écrit par l'IA d'après la page");
  });

  test('The question says what goes down', async () => {
    const app = await openPassages(tipExample(), { passages: two() });
    await chooseFromMenu('Réanalyser maintenant');
    expect(alertsShown()[0]!.message).toMatch(
      /gardées\. Tes 2 passages descendent dans «\sNoté par toi\s»\.$/,
    );
    expect(await passagesWritten(app)).toEqual([]);
    await tearDown();

    await openPassages(tipExample(), { passages: two().slice(0, 1) });
    await chooseFromMenu('Réanalyser maintenant');
    expect(alertsShown().at(-1)!.message).toMatch(/Ton passage descend dans «\sNoté par toi\s»\.$/);
    await tearDown();

    // Changed then removed, it is not in the fiche: its words go down all the same.
    const gone = [aPassage(AT, step(0), 'Tiédir.'), aPassage(AT, step(0), null, change('removed'))];
    await openPassages(tipExample(), { passages: gone });
    expect(origin()).not.toContain('de toi');
    await chooseFromMenu('Réanalyser maintenant');
    expect(alertsShown().at(-1)!.message).toMatch(/Ton passage descend dans «\sNoté par toi\s»\.$/);
  });
});
