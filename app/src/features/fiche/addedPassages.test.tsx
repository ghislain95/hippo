// What the user writes beside the passages of Hippo (RG-164, fiche-passages design D10, D11): an annotation,
// a passage of their own, and « Annuler » once one is taken away. On the app's real routes.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import {
  ANALYZED_AT,
  genericExample,
  plain,
  recipeExample,
  resourceExample,
  tipExample,
} from '@/features/fiche/__fixtures__/fiche';
import {
  addAfter,
  annotate,
  annotation,
  annotations,
  fieldOf,
  focusedActions,
  focusedFields,
  forgetFocusedFields,
  marks,
  openPassages,
  passage,
  passagesWritten,
  recordsWritten,
  removedLines,
  rewrite,
  startWritingOn,
  template,
  touch,
  typeIn,
} from '@/features/fiche/__fixtures__/passageChange';
import { button, layer, settleLayer } from '@/features/fiche/__fixtures__/titleChange';
import { AROUND } from '@/features/fiche/editing/LiftedPassage';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { rowOf } from '@/features/library/__fixtures__/rows';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  actionsOf,
  alertsShown,
  allTexts,
  chooseAction,
  goBack,
  press,
  pressAlertButton,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { resetSettings } from '@/testing/settings';
import { notedGround } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

/** What a card is over its text: its room, and what it grows by for 300 points of text. */
const ABOVE = AROUND.y + 2;

const hidden = { includeHiddenElements: true };
const STEPS = tipExample().steps.map(plain) as [string, string, string];
const questions = () => alertsShown().map(({ title }) => title);
const toast = () => within(screen.getByTestId('toast'));
const numbers = () =>
  template()
    .getAllByTestId('fiche-step-number')
    .map((number) => textOf(number));
const addedMarks = () => template().queryAllByRole('button', { name: 'Ajouté par toi', ...hidden });
/** The texts of the fiche among these, in the order it shows them. */
const inOrder = (texts: readonly string[]) => {
  const shown = allTexts(screen.getByTestId('fiche-template', hidden)).map((node) => textOf(node));
  return shown.filter((text, index) => texts.includes(text) && shown.indexOf(text) === index);
};

beforeEach(async () => {
  forgetFocusedFields();
  resetSettings();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The actions of a passage', () => {
  test('are four, and « Remettre » is with the words of Hippo', async () => {
    await openPassages(tipExample());
    const actions = () =>
      within(within(layer()!).getByTestId('passage-actions-row'))
        .getAllByRole('button')
        .map((each) => textOf(each));
    await touch(STEPS[0]);
    expect(actions()).toEqual(['Modifier', 'Annoter', 'Ajouter', 'Retirer']);
    await press(button('Fermer'));
    await settleLayer();

    await rewrite(STEPS[0], 'Tiédir.');
    await settleLayer();
    await touch('Tiédir.');
    expect(actions()).toEqual(['Modifier', 'Annoter', 'Ajouter', 'Retirer']);
    const former = within(layer()!).getByTestId('passage-former');
    // Near their title, whose « Remettre » is a whole target, and apart from the actions.
    const words = within(former).getByTestId('passage-former-words');
    expect(styleOf(within(former).getByRole('button', { name: 'Remettre' })).minHeight).toBe(44);
    expect(Number(styleOf(words).marginTop)).toBeLessThan(-6);
    expect(styleOf(words).marginBottom).toBe(themeFor('light').spacing.md);
    expect(within(former).getByText('Hippo avait écrit')).toBeVisible();
    expect(within(former).getByRole('button', { name: 'Remettre' })).toBeVisible();
  });
});

describe('A passage is annotated', () => {
  test('An annotation is read under its passage', async () => {
    const app = await openPassages(tipExample());
    await touch(STEPS[0]);
    await press(button('Annoter'));
    await settle(400);

    // An empty card, that says what it is about: its passage is back in the fiche, under the veil.
    expect(fieldOf('Annotation')!.props).toMatchObject({ value: '' });
    expect(focusedFields()).toEqual(['Annotation']);
    expect(within(layer()!).getByText(/^À propos de\s: /)).toHaveTextContent(
      new RegExp(`${STEPS[0].slice(0, 12)}`),
    );
    expect(styleOf(passage(STEPS[0])).opacity).not.toBe(0);
    expect(button("C'est bon")).toBeDisabled();
    expect(await passagesWritten(app)).toEqual([]);

    await typeIn(' Mon four chauffe trop. ', 'Annotation');
    await press(button("C'est bon"));
    await settleLayer();
    await goBack();
    expect(app.pathname()).toBe('/list');
    await press(rowOf(app.item.title));
    await settle();

    expect(layer()).toBeNull();
    expect(questions()).toEqual([]);
    expect(annotations()).toHaveLength(1);
    expect(within(annotation('Mon four chauffe trop.')).getByText('Noté par toi')).toBeVisible();
    expect(styleOf(annotation('Mon four chauffe trop.')).backgroundColor).toBe(
      notedGround(themeFor('light').colors.background),
    );
    // The card of its text, once lifted, leaves the title over it whole.
    expect(Number(styleOf(annotation('Mon four chauffe trop.')).gap)).toBeGreaterThan(ABOVE);
    // The passage is the one of Hippo still.
    expect(template().getByText(STEPS[0])).toBeVisible();
    expect(marks()).toEqual([]);
    expect(await recordsWritten(app)).toEqual([
      {
        change: 'annotated',
        analyzed_at: ANALYZED_AT,
        path: 'steps/0',
        hippo_text: tipExample().steps[0],
        hippo_quantity: null,
        text: 'Mon four chauffe trop.',
        quantity: null,
      },
    ]);
  });

  test('« Annoter » opens the one there is, that a touch lifts too', async () => {
    const app = await openPassages(tipExample());
    await annotate(STEPS[0], 'Trop chaud.');
    await settleLayer();
    const [first] = await passagesWritten(app);

    await touch(STEPS[0]);
    await press(button('Annoter'));
    expect(fieldOf('Annotation')!.props.value).toBe('Trop chaud.');
    await typeIn('Bien trop chaud.', 'Annotation');
    await press(button("C'est bon"));
    await settleLayer();
    expect(annotations()).toHaveLength(1);
    expect(await passagesWritten(app)).toEqual([
      { passage: { ...first!.passage, text: 'Bien trop chaud.' } },
    ]);

    await press(annotation('Bien trop chaud.'));
    const lifted = within(layer()!);
    expect(
      lifted.getAllByRole('button').map((each) => textOf(each) || each.props.accessibilityLabel),
    ).toEqual(['Fermer', 'Modifier', 'Retirer']);
    await press(button('Modifier'));
    expect(fieldOf('Annotation')!.props.value).toBe('Bien trop chaud.');
  });

  test('A removed annotation comes back', async () => {
    const app = await openPassages(tipExample());
    await annotate(STEPS[0], 'Trop chaud.\n\nVraiment.');
    await settleLayer();
    const [written] = await passagesWritten(app);

    await press(annotation(/^Trop chaud\./));
    await press(button('Retirer'));
    await settleLayer();
    expect(annotations()).toEqual([]);
    expect(removedLines()).toEqual([]);
    expect(questions()).toEqual([]);
    expect(await passagesWritten(app)).toEqual([{ removed_passage: written!.passage!.id }]);

    expect(toast().getByText('Annotation retirée.')).toBeVisible();
    await press(toast().getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(annotation(/^Trop chaud\.\s+Vraiment\.$/)).toBeVisible();
    // The same record, under the same name.
    expect(await passagesWritten(app)).toEqual([written]);
  });

  test('one that could not be removed says so, without « Annuler »', async () => {
    const app = await openPassages(tipExample());
    await annotate(STEPS[0], 'Trop chaud.');
    await settleLayer();
    await press(annotation('Trop chaud.'));
    app.breakQueue(true);
    await press(button('Retirer'));
    await settleLayer();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(screen.queryByTestId('toast')).toBeNull();
    expect(annotation('Trop chaud.')).toBeVisible();
  });

  test('a changed passage, an ingredient and a text on its own have theirs', async () => {
    await openPassages(recipeExample());
    await annotate('200 g spaghetti', 'Ou des linguine.');
    await settleLayer();
    await annotate(recipeExample().steps[0]!, 'Al dente.');
    await settleLayer();
    await rewrite(recipeExample().steps[0]!, 'Cuire.');
    await settleLayer();
    expect(annotation('Ou des linguine.')).toBeVisible();
    expect(annotation('Al dente.')).toBeVisible();
    // It quotes the passage as it is read.
    await touch('Cuire.');
    await press(button('Annoter'));
    await settle(400);
    expect(within(layer()!).getByText(/^À propos de\s: Cuire\.$/)).toBeVisible();
    await press(button('Annuler'));
    await settleLayer();
    expect(template().getAllByRole('checkbox')).toHaveLength(recipeExample().ingredients.length);
    await tearDown();

    await openPassages(genericExample());
    await annotate(plain(genericExample().summary), 'À relire.');
    await settleLayer();
    expect(annotation('À relire.')).toBeVisible();
  });
});

describe('A passage is added', () => {
  test('An added step takes its number', async () => {
    const app = await openPassages(tipExample());
    await touch(STEPS[0]);
    await press(button('Ajouter'));
    await settle(400);
    expect(fieldOf()!.props).toMatchObject({
      value: '',
      submitBehavior: 'newline',
    });
    expect(focusedFields()).toEqual(['Passage']);
    expect(within(layer()!).getByText(/^Après\s: /)).toHaveTextContent(
      new RegExp(`^Après\\s: ${STEPS[0]}$`),
    );
    expect(within(layer()!).getByText(/^Après\s: /).props.numberOfLines).toBe(1);
    await typeIn('Attendre.');
    await press(button("C'est bon"));
    await settleLayer();

    expect(numbers()).toEqual(['1', '2', '3', '4']);
    expect(inOrder([...STEPS, 'Attendre.'])).toEqual([STEPS[0], 'Attendre.', STEPS[1], STEPS[2]]);
    expect(addedMarks()).toHaveLength(1);
    expect(marks()).toEqual([]);
    expect(template().getAllByTestId('margin-stroke', hidden)).toHaveLength(1);
    expect(await recordsWritten(app)).toEqual([
      {
        change: 'added',
        analyzed_at: ANALYZED_AT,
        path: 'steps/0',
        hippo_text: tipExample().steps[0],
        hippo_quantity: null,
        text: 'Attendre.',
        quantity: null,
      },
    ]);
  });

  test('it is changed, another comes after it, and it goes with « Annuler »', async () => {
    const app = await openPassages(tipExample());
    await addAfter(STEPS[0], 'Attendre.');
    await settleLayer();
    await rewrite('Attendre.', 'Attendre une heure.');
    await settleLayer();
    const [first] = await passagesWritten(app);
    expect(await passagesWritten(app)).toHaveLength(1);

    await touch('Attendre une heure.');
    const lifted = within(layer()!);
    expect(lifted.queryByRole('button', { name: 'Annoter' })).toBeNull();
    expect(lifted.queryByText('Hippo avait écrit')).toBeNull();
    await press(button('Ajouter'));
    await typeIn('Puis servir.');
    await press(button("C'est bon"));
    await settleLayer();
    // Each comes right after the one it was asked on, whatever is there already.
    await addAfter(STEPS[0], 'Ranger.');
    await settleLayer();
    await addAfter('Attendre une heure.', 'Goûter.');
    await settleLayer();
    const all = ['Ranger.', 'Attendre une heure.', 'Goûter.', 'Puis servir.'];
    expect(inOrder([...STEPS, ...all])).toEqual([STEPS[0], ...all, STEPS[1], STEPS[2]]);

    await touch('Attendre une heure.');
    await press(button('Retirer'));
    await settleLayer();
    expect(template().queryByText('Attendre une heure.')).toBeNull();
    expect(removedLines()).toEqual([]);
    expect(toast().getByText('Ajout retiré.')).toBeVisible();
    await press(toast().getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(inOrder([...STEPS, ...all])).toEqual([STEPS[0], ...all, STEPS[1], STEPS[2]]);
    expect((await passagesWritten(app)).at(-1)).toEqual(first);
  });

  test('its card says after what it comes, changed later too', async () => {
    await openPassages(tipExample());
    const after = () => textOf(within(layer()!).getByText(/^Après\s: /)).replace(/\s/g, ' ');
    await addAfter(STEPS[0], 'Attendre.\nLongtemps.');
    await settleLayer();
    await touch(/^Attendre\./);
    await press(button('Ajouter'));
    await settle(400);
    expect(after()).toBe('Après : Attendre.');
    await typeIn('Servir.');
    await press(button("C'est bon"));
    await settleLayer();
    await startWritingOn('Servir.');
    expect(after()).toBe('Après : Attendre.');
  });

  test('that of an ingredient too, and for how many', async () => {
    await openPassages(recipeExample());
    await press(template().getByRole('button', { name: 'Plus de portions' }));
    await touch(/spaghetti$/);
    await press(button('Ajouter'));
    await settle(400);
    const card = within(screen.getByTestId('passage-form-scroll'));
    // How it comes is in `passagesMotion.test.tsx`.
    expect(card.getByText(/^Après\s: spaghetti$/)).toBeTruthy();
    expect(card.getByText(/^Pour 2\spersonnes$/)).toBeTruthy();
  });

  test('changed later, it is not said to be added again', async () => {
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    await openPassages(tipExample());
    await addAfter(STEPS[0], 'Attendre.');
    await settleLayer();
    expect(said).toHaveBeenLastCalledWith('Passage ajouté');
    await rewrite('Attendre.', 'Attendre une heure.');
    await settleLayer();
    expect(said).toHaveBeenLastCalledWith('Passage gardé');
  });

  test('an ingredient has its two fields, its circle, and leaves the ticks alone', async () => {
    const app = await openPassages(recipeExample());
    const row = (name: string | RegExp) => template().getByRole('checkbox', { name });
    await press(within(row(/citron/)).getByTestId('check-circle'));
    await touch('200 g spaghetti');
    await press(button('Ajouter'));
    expect(fieldOf('Quantité')!.props.value).toBe('');
    await typeIn('2 gousses', 'Quantité');
    await typeIn('ail', 'Ingrédient');
    await press(button("C'est bon"));
    await settleLayer();

    expect(row('2 gousses ail')).not.toBeChecked();
    expect(row(/citron/)).toBeChecked();
    expect(addedMarks()).toHaveLength(1);
    expect(await recordsWritten(app)).toMatchObject([
      { change: 'added', path: 'ingredients/0', text: 'ail', quantity: '2 gousses' },
    ]);
    await press(within(row('2 gousses ail')).getByTestId('check-circle'));
    expect(row('2 gousses ail')).toBeChecked();
  });

  test('in a text on its own it is a paragraph more, under an alternative too', async () => {
    const fiche = resourceExample();
    await openPassages(fiche);
    await addAfter(plain(fiche.what_it_is), 'Un ajout.');
    await settleLayer();
    await addAfter(/^sqlite3/, 'Sans rien installer.');
    await settleLayer();
    expect(template().getByText(plain(fiche.what_it_is))).toBeVisible();
    expect(template().getByText('Un ajout.')).toBeVisible();
    // Alone, without the name of the alternative again.
    expect(template().getByText('Sans rien installer.')).toBeVisible();
    expect(addedMarks()).toHaveLength(2);
  });

  test('nothing is added when it is given up, once asked', async () => {
    const app = await openPassages(tipExample());
    await touch(STEPS[0]);
    await press(button('Ajouter'));
    await press(button('Annuler'));
    await settleLayer();
    expect(layer()).toBeNull();
    expect(questions()).toEqual([]);

    await touch(STEPS[0]);
    await press(button('Annoter'));
    await typeIn('Trop', 'Annotation');
    await press(button('Annuler'));
    expect(questions()).toEqual(['Abandonner tes changements ?']);
    await pressAlertButton('Abandonner');
    await settleLayer();
    expect(layer()).toBeNull();
    expect(styleOf(passage(STEPS[0])).opacity).not.toBe(0);
    expect(await passagesWritten(app)).toEqual([]);
  });

  test('words that could not be kept stay in their card', async () => {
    const app = await openPassages(tipExample());
    await touch(STEPS[0]);
    await press(button('Ajouter'));
    await typeIn('Attendre.');
    app.breakQueue(true);
    await press(button("C'est bon"));
    await settleLayer();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(fieldOf()!.props.value).toBe('Attendre.');
    app.breakQueue(false);
    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText('Attendre.')).toBeVisible();
    expect(await passagesWritten(app)).toHaveLength(1);
  });
});

describe('What the other iPhone wrote meanwhile stays', () => {
  test('on an annotation being written', async () => {
    const mine = aPassage(
      { analyzed_at: ANALYZED_AT },
      { path: 'steps/0', text: tipExample().steps[0]! },
      'Trop chaud.',
      { change: 'annotated' },
    );
    const app = await openPassages(tipExample(), { passages: [mine] });
    await press(annotation('Trop chaud.'));
    await press(button('Modifier'));
    await typeIn('Les mots de A.', 'Annotation');
    await app.syncs({
      items: [{ ...app.item, passages: [{ ...mine, text: 'Les mots de B.' }] }],
    });
    await press(button("C'est bon"));
    await settleLayer();
    expect(layer()).toBeNull();
    // On the words just written, not on those of the other iPhone.
    expect(focusedActions()).toBe(annotation('Les mots de A.').props.accessibilityActions);
    expect(annotation('Les mots de A.')).toBeVisible();
    expect(within(screen.getByTestId('words-left')).getByText('Les mots de B.')).toBeVisible();
  });
});

describe('« Annuler » that the iPhone cannot keep', () => {
  test('comes back with the words, and a second one brings them back', async () => {
    const app = await openPassages(tipExample());
    await annotate(STEPS[0], 'Trop chaud.');
    await settleLayer();
    await press(annotation('Trop chaud.'));
    await press(button('Retirer'));
    await settleLayer();
    app.breakQueue(true);
    await press(toast().getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(annotations()).toEqual([]);
    // Once it is read: the message would be gone behind it.
    await pressAlertButton('OK');
    expect(toast().getByText('Annotation retirée.')).toBeVisible();

    app.breakQueue(false);
    await settle(400);
    await press(toast().getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(annotation('Trop chaud.')).toBeVisible();
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});

describe('VoiceOver does all of it without the touch', () => {
  test('taken away from its actions, what was read beside it has the focus', async () => {
    await openPassages(tipExample());
    await annotate(STEPS[0], 'Trop chaud.');
    await settleLayer();
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await chooseAction(annotation('Trop chaud.'), 'Retirer');
    await settle();
    expect(focusedActions()).toBe(passage(STEPS[0]).props.accessibilityActions);
  });

  test('from the actions of the passage, and of what was written beside it', async () => {
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    await openPassages(tipExample());
    expect(actionsOf(passage(STEPS[0]))).toEqual(['Modifier', 'Annoter', 'Ajouter', 'Retirer']);

    await chooseAction(passage(STEPS[0]), 'Annoter');
    await fireEvent.changeText(fieldOf('Annotation')!, 'Trop chaud.');
    await press(button("C'est bon"));
    await settleLayer();
    expect(said).toHaveBeenLastCalledWith('Annotation gardée');
    expect(annotation('Trop chaud.').props.accessibilityLabel).toBe('Noté par toi, Trop chaud.');
    expect(actionsOf(annotation('Trop chaud.'))).toEqual(['Modifier', 'Retirer']);

    await chooseAction(passage(STEPS[0]), 'Ajouter');
    await typeIn('Attendre.');
    await press(button("C'est bon"));
    await settleLayer();
    expect(said).toHaveBeenLastCalledWith('Passage ajouté');
    expect(actionsOf(passage('Attendre.'))).toEqual(['Modifier', 'Ajouter', 'Retirer']);

    // Given up, it goes back to the passage it was opened from.
    await chooseAction(passage(STEPS[1]), 'Ajouter');
    await press(button('Annuler'));
    await settleLayer();
    expect(focusedActions()).toBe(passage(STEPS[1]).props.accessibilityActions);

    await chooseAction(annotation('Trop chaud.'), 'Retirer');
    await settle();
    expect(said).toHaveBeenLastCalledWith('Annotation retirée.');
    await press(toast().getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(annotation('Trop chaud.')).toBeVisible();
  });
});
