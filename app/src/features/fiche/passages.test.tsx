// The passages of a fiche, changed, removed and put back by its user (RG-164, fiche-passages design D9, D10),
// on the app's real routes. What moves is in `passagesMotion.test.tsx`.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Linking, ScrollView } from 'react-native';

import {
  ANALYZED_AT,
  EXAMPLES,
  genericExample,
  noteExample,
  plain,
  recipeExample,
  resourceExample,
  techArticleFiche,
  tipExample,
  tutorialFiche,
  type ExampleName,
} from '@/features/fiche/__fixtures__/fiche';
import {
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
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aPassage } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { passagePaths } from '@/features/offline/passages';
import {
  actionsOf,
  alertsShown,
  allTexts,
  chooseAction,
  chooseFromMenu,
  clipboardTexts,
  ficheMenu,
  goBack,
  moveKeyboard,
  press,
  pressAlertButton,
  settle,
  styleOf,
  textOf,
} from '@/testing/renderApp';
import { resetSettings } from '@/testing/settings';

const ABANDON = 'Abandonner tes changements ?';
const questions = () => alertsShown().map(({ title }) => title);
const hidden = { includeHiddenElements: true };
const ITEM = { analyzed_at: ANALYZED_AT };
const EXTRA = [
  { heading: 'Une section libre', body: 'Son seul texte.', code: [] },
  { heading: 'Une autre', body: 'Un autre texte.', code: [] },
];

beforeEach(async () => {
  forgetFocusedFields();
  resetSettings();
  jest.mocked(Linking.openURL).mockReset().mockResolvedValue(undefined);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

/** What is at a path of a fiche, as its template reads it. */
function readAt(fiche: unknown, path: string): string {
  const value = path
    .split('/')
    .reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], fiche);
  if (typeof value === 'string') {
    return plain(value);
  }
  const { name, quantity, note } = value as Record<string, string | null>;
  return [quantity, name, note && `(${note})`].filter((part) => part).join(' ');
}

/** The text of the fiche a passage is in: an alternative has its name before it. */
const holding = (text: string) => (whole: string) => whole === text || whole.endsWith(`: ${text}`);

describe('Touching a passage lifts it with its actions', () => {
  test.each(Object.keys(EXAMPLES) as ExampleName[])(
    'Every passage of every type lifts (%s)',
    async (name) => {
      const fiche =
        name === 'tech_article' || name === 'generic'
          ? EXAMPLES[name]
          : { ...EXAMPLES[name], extra_sections: EXTRA };
      await openPassages(fiche);
      const paths = passagePaths(fiche);
      expect(paths.length).toBeGreaterThan(2);

      const lifted = new Set<string>();
      for (const path of paths) {
        const read = readAt(fiche, path);
        const text = allTexts(screen.getByTestId('fiche-template')).find((node) =>
          holding(read)(textOf(node)),
        );
        expect([path, text === undefined]).toEqual([path, false]);
        await press(text!);
        expect([path, layer() !== null]).toEqual([path, true]);
        for (const name of ['Modifier', 'Annoter', 'Ajouter', 'Retirer']) {
          expect(within(layer()!).getByRole('button', { name })).toBeVisible();
        }
        lifted.add(textOf(text!));
        await press(button('Fermer'));
        await settleLayer();
        expect(layer()).toBeNull();
      }

      // Nothing else does: the headings, the facts, the code, what is in a row beside a passage.
      const others = allTexts(screen.getByTestId('fiche-template')).filter((node) => {
        for (let up = node.parent; up !== null; up = up.parent) {
          // A button does what it says; a passage has the text of its own spans.
          if (up.props.accessibilityRole === 'button' || up.props.accessibilityRole === 'link') {
            return false;
          }
          if (up.type === 'Text' && lifted.has(textOf(up))) {
            return false;
          }
        }
        return !lifted.has(textOf(node));
      });
      expect(others.length).toBeGreaterThan(1);
      for (const text of others) {
        await fireEvent.press(text);
        expect([textOf(text), layer()]).toEqual([textOf(text), null]);
      }
    },
    60_000,
  );

  test('A passage put down changes nothing', async () => {
    const app = await openPassages(tipExample());
    const step = tipExample().steps[0]!;
    await touch(step);
    // The one in the fiche leaves its place to it.
    expect(styleOf(passage(step)).opacity).toBe(0);
    expect(within(layer()!).getByText(step)).toBeVisible();

    await press(button('Fermer'));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(styleOf(passage(step)).opacity).not.toBe(0);
    expect(await passagesWritten(app)).toEqual([]);
    expect(marks()).toEqual([]);
  });

  test('A fiche in the format of a former type is changed too', async () => {
    const app = await openPassages(tipExample(), { content_type: 'recipe' });
    await rewrite(tipExample().steps[0]!, 'Tiédir le vinaigre.');
    await settleLayer();
    expect(template().getByText('Tiédir le vinaigre.')).toBeVisible();
    expect(await passagesWritten(app)).toHaveLength(1);
  });

  test('a fiche shown by the fallback has none', async () => {
    await openPassages({ ...tipExample(), steps: 'Un texte au lieu d’une liste.' });
    await touch(plain(tipExample().tip));
    expect(layer()).toBeNull();
    expect(ficheMenu().queryByRole('button', { name: 'Modifier un passage' })).toBeNull();
  });

  test('a long press selects the text, and lifts nothing', async () => {
    await openPassages(recipeExample());
    for (const read of [recipeExample().steps[1]!, '200 g spaghetti']) {
      const text = template().getByText(read);
      expect(text.props.selectable).toBe(true);
      await fireEvent(text, 'longPress');
      await settle();
      expect(layer()).toBeNull();
      expect(template().getByRole('checkbox', { name: '200 g spaghetti' })).not.toBeChecked();
    }
  });

  test('a scroll that starts on a passage takes the touch from it', async () => {
    await openPassages(recipeExample());
    const step = passage(recipeExample().steps[1]!);
    const at = {
      currentTarget: { measure: () => undefined },
      nativeEvent: { pageX: 20, pageY: 20, touches: [], changedTouches: [] },
      persist: () => undefined,
      dispatchConfig: {},
    };
    expect(step.props.onResponderTerminationRequest()).toBe(true);
    await act(async () => {
      step.props.onResponderGrant(at);
      step.props.onResponderTerminate(at);
    });
    await settle();
    expect(layer()).toBeNull();
  });

  test('a link and a code still answer the finger themselves', async () => {
    await openPassages(techArticleFiche());
    const [link] = techArticleFiche().links;
    await press(template().getByText(link!.label));
    expect(Linking.openURL).toHaveBeenCalledWith(link!.url);
    const [copy] = template().getAllByRole('button', { name: 'Copier le code' });
    await press(copy!);
    expect(clipboardTexts()).toHaveLength(1);
    expect(layer()).toBeNull();
  });
});

describe('A passage is changed and put back', () => {
  const STEP = tipExample().steps[0]!;

  test('A passage is changed without network', async () => {
    const app = await openPassages(tipExample());

    await startWritingOn(STEP);
    expect(fieldOf()!.props.value).toBe(STEP);
    expect(focusedFields()).toEqual(['Passage']);
    // The return key goes to another line: « C'est bon » alone keeps it.
    expect(fieldOf()!.props.submitBehavior).toBe('newline');
    await typeIn('  Tiédir le vinaigre.\n\nSans bouillir. ');
    await press(button("C'est bon"));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(template().getByText(/^Tiédir le vinaigre\.\s+Sans bouillir\.$/)).toBeVisible();
    expect(marks()).toHaveLength(1);
    expect(template().getAllByTestId('margin-stroke', hidden)).toHaveLength(1);
    expect(await recordsWritten(app)).toEqual([
      {
        change: 'changed',
        analyzed_at: ANALYZED_AT,
        path: 'steps/0',
        hippo_text: STEP,
        hippo_quantity: null,
        text: 'Tiédir le vinaigre.\n\nSans bouillir.',
        quantity: null,
      },
    ]);
    expect(questions()).toEqual([]);
  });

  test('changed again, it is the same record', async () => {
    const app = await openPassages(tipExample());
    await rewrite(STEP, 'Tiédir.');
    await settleLayer();
    const [first] = await passagesWritten(app);
    await rewrite('Tiédir.', 'Chauffer.');
    await settleLayer();

    const written = await passagesWritten(app);
    expect(written).toHaveLength(1);
    expect(written[0]!.passage).toEqual({ ...first!.passage, text: 'Chauffer.' });
  });

  test('The text of Hippo is put back', async () => {
    const app = await openPassages(tipExample());
    await rewrite(STEP, 'Tiédir.');
    await settleLayer();

    await touch('Tiédir.');
    expect(within(layer()!).getByLabelText(`Hippo avait écrit, ${STEP}`)).toBeVisible();
    await press(button('Remettre'));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(template().getByText(STEP)).toBeVisible();
    expect(marks()).toEqual([]);
    expect(template().queryByTestId('margin-stroke', hidden)).toBeNull();
    const [last] = await passagesWritten(app);
    expect(last).toEqual({ removed_passage: expect.any(String) });
  });

  test('« Modifié par toi » is not seen cut under the actions of its passage', async () => {
    await openPassages(tipExample(), {
      passages: [aPassage(ITEM, { path: 'steps/0', text: STEP }, 'Tiédir.')],
    });
    /** The opacity of what is around the words, all together. */
    const seen = () => {
      let opacity = 1;
      for (let view = marks()[0]!.parent; view !== null; view = view.parent) {
        opacity *= Number(styleOf(view).opacity ?? 1);
      }
      return opacity;
    };
    expect(seen()).toBe(1);
    await touch('Tiédir.');
    expect(seen()).toBe(0);
    await press(button('Fermer'));
    await settleLayer();
    expect(seen()).toBe(1);
  });

  test('« Modifié par toi » lifts it too', async () => {
    await openPassages(tipExample());
    await rewrite(STEP, 'Tiédir.');
    await settleLayer();
    await press(marks()[0]!);
    expect(within(layer()!).getByText('Hippo avait écrit')).toBeVisible();
  });

  test('typing the words of Hippo again puts them back', async () => {
    const app = await openPassages(tipExample());
    await rewrite(STEP, 'Tiédir.');
    await settleLayer();
    await rewrite('Tiédir.', ` ${STEP}`);
    await settleLayer();
    expect(marks()).toEqual([]);
    expect(await passagesWritten(app)).toEqual([{ removed_passage: expect.any(String) }]);
  });

  test('the marks of bold and code are in the field only', async () => {
    const [, step] = tipExample().steps;
    await openPassages(tipExample());
    await touch(plain(step!));
    expect(within(layer()!).getByText(plain(step!))).toBeVisible();
    expect(within(layer()!).queryByText(/\*\*/)).toBeNull();
    await press(button('Modifier'));
    expect(fieldOf()!.props.value).toBe(step);
    await typeIn(`${step} Encore **une fois**.`);
    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText(`${plain(step!)} Encore une fois.`)).toBeVisible();
    await touch(`${plain(step!)} Encore une fois.`);
    expect(within(layer()!).getByLabelText(`Hippo avait écrit, ${plain(step!)}`)).toBeVisible();
  });

  test('a blank passage, or one too long, cannot be kept', async () => {
    const app = await openPassages(tipExample());
    await startWritingOn(STEP);
    for (const refused of ['', ' \n\u00a0', 'a'.repeat(10_001)]) {
      await typeIn(refused);
      expect(button("C'est bon")).toBeDisabled();
    }
    expect(await passagesWritten(app)).toEqual([]);
  });

  test('leaving with words not kept asks first', async () => {
    const app = await openPassages(tipExample());
    await startWritingOn(STEP);
    await press(button('Annuler'));
    await settleLayer();
    expect(questions()).toEqual([]);

    await startWritingOn(STEP);
    await typeIn('Tiédir.');
    await press(button('Annuler'));
    expect(questions()).toEqual([ABANDON]);
    await pressAlertButton('Continuer');
    expect(fieldOf()!.props.value).toBe('Tiédir.');
    // By the button of the bar, or the gesture from the edge.
    await goBack();
    expect(questions()).toEqual([ABANDON, ABANDON]);
    await pressAlertButton('Continuer');
    expect(app.pathname()).toBe(`/item/${app.item.id}`);
    expect(fieldOf()!.props.value).toBe('Tiédir.');
    await press(button('Annuler'));
    await pressAlertButton('Abandonner');
    await settleLayer();
    expect(layer()).toBeNull();
    expect(template().getByText(STEP)).toBeVisible();
    expect(await passagesWritten(app)).toEqual([]);
  });

  test('words that could not be kept are not lost', async () => {
    const app = await openPassages(tipExample());
    await startWritingOn(STEP);
    await typeIn('Tiédir.');
    app.breakQueue(true);
    await press(button("C'est bon"));
    await settleLayer();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(fieldOf()!.props.value).toBe('Tiédir.');

    app.breakQueue(false);
    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText('Tiédir.')).toBeVisible();
  });

  test('Words written on a fiche replaced meanwhile are kept', async () => {
    const app = await openPassages(tipExample());
    await startWritingOn(STEP);
    await typeIn('Tiédir.');

    const again = '2026-12-02T03:00:00Z';
    const steps = ['Une étape réécrite.', 'Une seconde.'];
    await app.syncs({
      items: [{ ...app.item, analyzed_at: again, fiche: { ...tipExample(), steps } }],
    });
    expect(fieldOf()!.props.value).toBe('Tiédir.');
    // Nothing of the new fiche is hidden for it.
    expect(styleOf(passage('Une étape réécrite.')).opacity).not.toBe(0);

    await press(button("C'est bon"));
    await settleLayer();
    expect(layer()).toBeNull();
    expect(template().getByText('Une étape réécrite.')).toBeVisible();
    expect(template().queryByText('Tiédir.')).toBeNull();
    expect(marks()).toEqual([]);
    // On the analysis they were written on: they have no place in the new one, and are not lost.
    expect(await recordsWritten(app)).toMatchObject([
      { analyzed_at: ANALYZED_AT, path: 'steps/0', hippo_text: STEP, text: 'Tiédir.' },
    ]);
    expect(questions()).toEqual([]);
  });

  test('Two versions of one passage are both kept, the field open meanwhile', async () => {
    const app = await openPassages(tipExample());
    await startWritingOn(STEP);
    await typeIn('Les mots de A.');
    const theirs = aPassage(app.item, { path: 'steps/0', text: STEP }, 'Les mots de B.');
    await app.syncs({ items: [{ ...app.item, passages: [theirs] }] });
    expect(fieldOf()!.props.value).toBe('Les mots de A.');

    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText('Les mots de A.')).toBeVisible();
    expect(within(screen.getByTestId('words-left')).getByText('Les mots de B.')).toBeVisible();
    const [written] = await passagesWritten(app);
    expect(written!.passage!.id).not.toBe(theirs.id);
  });

  test('the same when both had the same version to change', async () => {
    const app = await openPassages(tipExample(), {
      passages: [aPassage(ITEM, { path: 'steps/0', text: STEP }, 'Tiédir.')],
    });
    await startWritingOn('Tiédir.');
    await typeIn('Les mots de A.');
    const theirs = { ...app.item.passages![0]!, text: 'Les mots de B.' };
    await app.syncs({ items: [{ ...app.item, passages: [theirs] }] });
    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText('Les mots de A.')).toBeVisible();
    expect(within(screen.getByTestId('words-left')).getByText('Les mots de B.')).toBeVisible();
  });

  test('words kept on a passage removed meanwhile are read', async () => {
    const app = await openPassages(tipExample());
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    await startWritingOn(STEP);
    await typeIn('Les mots de A.');
    const removed = aPassage(app.item, { path: 'steps/0', text: STEP }, null, {
      change: 'removed',
    });
    await app.syncs({ items: [{ ...app.item, passages: [removed] }] });
    expect(removedLines()).toHaveLength(1);

    await press(button("C'est bon"));
    await settleLayer();
    expect(layer()).toBeNull();
    expect(removedLines()).toEqual([]);
    expect(template().getByText('Les mots de A.')).toBeVisible();
    expect(said).toHaveBeenLastCalledWith('Passage gardé');
    // Its removal goes first: words that could not be kept after it are kept once, by a second try.
    const [first, second, ...others] = await passagesWritten(app);
    expect(first).toEqual({ removed_passage: removed.id });
    expect(second).toMatchObject({ passage: { change: 'changed', text: 'Les mots de A.' } });
    expect(others).toEqual([]);
  });

  test('a passage only lifted is put down when its fiche is replaced', async () => {
    const app = await openPassages(tipExample());
    await touch(STEP);
    await app.syncs({
      items: [
        {
          ...app.item,
          analyzed_at: '2026-12-02T03:00:00Z',
          fiche: { ...tipExample(), steps: ['Une étape réécrite.'] },
        },
      ],
    });
    await settleLayer();
    expect(layer()).toBeNull();
  });

  test('a single text of its own is changed as well, plain or not', async () => {
    const fiche = resourceExample();
    await openPassages(fiche);
    await rewrite(plain(fiche.what_it_is), 'Un inspecteur.');
    await settleLayer();
    await rewrite(fiche.when_to_use!, 'Tous les jours.');
    await settleLayer();
    expect(template().getByText('Un inspecteur.')).toBeVisible();
    expect(template().getByText('Tous les jours.')).toBeVisible();

    // An alternative keeps its name, over its field.
    await startWritingOn(/^sqlite3/);
    expect(within(layer()!).getByText('sqlite3')).toBeVisible();
    expect(fieldOf('sqlite3')!.props.value).toBe(fiche.alternatives[0]!.note);
    await typeIn('sur la machine déjà', 'sqlite3');
    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText(/^sqlite3\s: sur la machine déjà$/)).toBeVisible();
    expect(marks()).toHaveLength(3);
  });

  test('only one passage is lifted at a time', async () => {
    await openPassages(tipExample());
    const [first, , third] = tipExample().steps;
    const [one, other] = [passage(first!), passage(third!)];
    await act(async () => {
      one.props.onClick({ nativeEvent: {} });
      other.props.onClick({ nativeEvent: {} });
    });
    await settle();
    expect(within(layer()!).getByText(first!)).toBeVisible();
    expect(within(layer()!).queryByText(third!)).toBeNull();
  });
});

describe('An ingredient has its circle and its words', () => {
  const spaghetti = () =>
    template().getByRole('checkbox', { name: /spaghetti|linguine/, ...hidden });

  test('the circle ticks, the words lift', async () => {
    const app = await openPassages(recipeExample());
    await press(within(spaghetti()).getByTestId('check-circle'));
    expect(spaghetti()).toBeChecked();
    expect(layer()).toBeNull();
    await press(within(spaghetti()).getByTestId('check-circle'));
    expect(spaghetti()).not.toBeChecked();

    await touch('200 g spaghetti');
    expect(layer()).not.toBeNull();
    expect(spaghetti()).not.toBeChecked();
    expect(await passagesWritten(app)).toEqual([]);
  });

  test('each is a whole target', async () => {
    await openPassages(recipeExample());
    const { minHeight, gap } = styleOf(spaghetti());
    expect(minHeight).toBe(44);
    // The circle, what is at its left in the box, and what is between it and the words.
    const { width } = styleOf(within(spaghetti()).getByTestId('check-circle'));
    const { left } = spaghetti().props.hitSlop as { left: number };
    expect(Number(width) + Number(gap) + left).toBeGreaterThanOrEqual(44);
    expect(styleOf(within(spaghetti()).getByTestId('ingredient-words')).minHeight).toBe(44);
  });

  test('An ingredient has two fields', async () => {
    const app = await openPassages(recipeExample());
    await startWritingOn('200 g spaghetti');
    expect(fieldOf('Quantité')!.props.value).toBe('200 g');
    expect(fieldOf('Ingrédient')!.props.value).toBe('spaghetti');
    expect(within(layer()!).getByText('Quantité')).toBeVisible();
    expect(within(layer()!).queryByText(/^Pour/)).toBeNull();

    await typeIn(' 250  g', 'Quantité');
    await typeIn('linguine', 'Ingrédient');
    await press(button("C'est bon"));
    await settleLayer();

    expect(spaghetti()).toHaveAccessibleName('250 g linguine');
    expect(marks()).toHaveLength(1);
    expect(await recordsWritten(app)).toEqual([
      {
        change: 'changed',
        analyzed_at: ANALYZED_AT,
        path: 'ingredients/0',
        hippo_text: 'spaghetti',
        hippo_quantity: '200 g',
        text: 'linguine',
        quantity: '250 g',
      },
    ]);
    await press(marks()[0]!);
    expect(within(layer()!).getByLabelText('Hippo avait écrit, 200 g spaghetti')).toBeVisible();
    await press(button('Remettre'));
    await settleLayer();
    expect(spaghetti()).toHaveAccessibleName('200 g spaghetti');
  });

  test('the return key goes from its quantity to its name, then keeps it', async () => {
    const app = await openPassages(recipeExample());
    await startWritingOn('200 g spaghetti');
    await typeIn('300 g', 'Quantité');
    await fireEvent(fieldOf('Quantité')!, 'submitEditing', { nativeEvent: { text: '300 g' } });
    expect(await passagesWritten(app)).toEqual([]);
    expect(fieldOf('Ingrédient')).not.toBeNull();
    await fireEvent(fieldOf('Ingrédient')!, 'submitEditing', { nativeEvent: { text: 'penne' } });
    await settleLayer();
    expect(await recordsWritten(app)).toMatchObject([{ quantity: '300 g', text: 'penne' }]);
  });

  test('its quantity may be left out, not its name', async () => {
    const app = await openPassages(recipeExample());
    await startWritingOn('200 g spaghetti');
    await typeIn(' ', 'Ingrédient');
    expect(button("C'est bon")).toBeDisabled();
    await typeIn('spaghetti', 'Ingrédient');
    await typeIn('a'.repeat(201), 'Quantité');
    expect(button("C'est bon")).toBeDisabled();
    await typeIn(' ', 'Quantité');
    await press(button("C'est bon"));
    await settleLayer();
    expect(spaghetti()).toHaveAccessibleName('spaghetti');
    expect(await recordsWritten(app)).toMatchObject([{ quantity: null, text: 'spaghetti' }]);
  });

  test('The field says for how many', async () => {
    await openPassages({ ...recipeExample(), steps: ['Cuire 200 g de spaghetti.', 'Servir.'] });
    await press(template().getByRole('button', { name: 'Plus de portions' }));
    await press(template().getByRole('button', { name: 'Plus de portions' }));
    await touch('400 g spaghetti');
    // Lifted as the fiche draws it.
    expect(within(layer()!).getByText('400 g spaghetti')).toBeVisible();
    await press(button('Modifier'));
    expect(fieldOf('Quantité')!.props.value).toBe('200 g');
    expect(within(layer()!).getByText(/^Pour 2\spersonnes$/)).toBeVisible();
    await typeIn('250 g', 'Quantité');
    await press(button("C'est bon"));
    await settleLayer();
    expect(template().getByText('500 g')).toBeVisible();

    // A step that quotes a quantity says it too, and only such a step.
    await startWritingOn('Cuire 500 g de spaghetti.'.replace('500', '400'));
    expect(fieldOf()!.props.value).toBe('Cuire 200 g de spaghetti.');
    expect(within(layer()!).getByText(/^Pour 2\spersonnes$/)).toBeVisible();
    await press(button('Annuler'));
    await settleLayer();
    await startWritingOn('Servir.');
    expect(within(layer()!).queryByText(/^Pour 2/)).toBeNull();
  });

  test('the card is read as it is drawn, and Hippo as he wrote for how many', async () => {
    await openPassages({ ...recipeExample(), steps: ['Cuire 200 g de spaghetti.', 'Servir.'] });
    await press(template().getByRole('button', { name: 'Plus de portions' }));
    await press(template().getByRole('button', { name: 'Plus de portions' }));
    const read = () => screen.getByTestId('lifted-passage').props.accessibilityLabel as string;
    await touch('Cuire 400 g de spaghetti.');
    expect(read()).toMatch(/^Cuire 400\sg \(recalculé\) de spaghetti\.$/);
    await press(button('Fermer'));
    await settleLayer();
    await touch('400 g spaghetti');
    expect(read()).toMatch(/^400\sg \(recalculé\) spaghetti$/);
    await press(button('Modifier'));
    await typeIn('250 g', 'Quantité');
    await press(button("C'est bon"));
    await settleLayer();

    await touch('500 g spaghetti');
    const former = within(layer()!).getByTestId('passage-former');
    expect(within(former).getByText(/^Pour 2\spersonnes$/)).toBeVisible();
    expect(
      within(former).getByLabelText(/^Hippo avait écrit, Pour 2\spersonnes, 200 g spaghetti$/),
    ).toBeVisible();
  });

  test('A change keeps the ticks and the portions', async () => {
    await openPassages(recipeExample());
    await press(template().getByRole('button', { name: 'Plus de portions' }));
    await press(within(spaghetti()).getByTestId('check-circle'));
    await touch(/citron/);
    await press(button('Retirer'));
    await settleLayer();
    await startWritingOn(/parmesan râpé$/);
    await typeIn('pecorino', 'Ingrédient');
    await press(button("C'est bon"));
    await settleLayer();

    expect(
      template()
        .getAllByRole('checkbox')
        .map((row) => Boolean(row.props.accessibilityState?.checked ?? row.props['aria-checked'])),
    ).toEqual([true, false, false]);
    expect(template().getByText(/^3\spersonnes$/)).toBeVisible();
    // Struck through once lifted too.
    await touch('300 g spaghetti');
    expect(styleOf(within(layer()!).getByText('300 g spaghetti')).textDecorationLine).toBe(
      'line-through',
    );
  });

  test('« Pas à pas » follows, ticks by the whole row, and lifts nothing', async () => {
    await openPassages(recipeExample());
    await rewrite(recipeExample().steps[0]!, 'Cuire al dente.');
    await settleLayer();
    await touch(/citron/);
    await press(button('Retirer'));
    await settleLayer();

    await press(template().getByRole('button', { name: 'Suivre la recette pas à pas' }));
    const mode = within(screen.getByTestId('step-mode'));
    expect(mode.getAllByRole('checkbox')).toHaveLength(3);
    await press(mode.getByText('200 g spaghetti'));
    expect(mode.getByRole('checkbox', { name: '200 g spaghetti' })).toBeChecked();
    await press(mode.getByText('Cuire al dente.', hidden));
    expect(mode.queryByText('Passage retiré', hidden)).toBeNull();
    expect(mode.queryByText('Modifié par toi', hidden)).toBeNull();
    expect(layer()).toBeNull();
  });
});

describe('A removed passage leaves a line that puts it back', () => {
  const [FIRST, SECOND] = tipExample().steps.map(plain) as [string, string];
  const numbers = () =>
    template()
      .getAllByTestId('fiche-step-number')
      .map((number) => textOf(number));

  test('A passage is removed, then put back', async () => {
    const app = await openPassages(tipExample());
    await rewrite(FIRST, 'Tiédir.');
    await settleLayer();
    await touch('Tiédir.');
    await press(button('Retirer'));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(questions()).toEqual([]);
    expect(template().queryByText('Tiédir.')).toBeNull();
    expect(removedLines()).toHaveLength(1);
    expect(styleOf(removedLines()[0]!).minHeight).toBe(44);
    // It has no number, and the next ones close up.
    expect(numbers()).toEqual(['1', '2']);
    expect((await recordsWritten(app))[1]).toEqual({
      change: 'removed',
      analyzed_at: ANALYZED_AT,
      path: 'steps/0',
      hippo_text: tipExample().steps[0],
      hippo_quantity: null,
      text: null,
      quantity: null,
    });

    await press(within(removedLines()[0]!).getByRole('button', { name: 'Remettre' }));
    await settle();
    expect(removedLines()).toEqual([]);
    expect(template().getByText('Tiédir.')).toBeVisible();
    expect(marks()).toHaveLength(1);
    expect(numbers()).toEqual(['1', '2', '3']);
  });

  test('removed on both iPhones, it comes back at once', async () => {
    const app = await openPassages(tipExample());
    const hippo = { path: 'steps/0', text: tipExample().steps[0]! };
    const twice = [1, 2].map(() => aPassage(app.item, hippo, null, { change: 'removed' }));
    await app.syncs({ items: [{ ...app.item, passages: twice }] });
    expect(removedLines()).toHaveLength(1);
    await press(within(removedLines()[0]!).getByRole('button', { name: 'Remettre' }));
    await settle();
    expect(removedLines()).toEqual([]);
    expect(template().getByText(FIRST)).toBeVisible();
  });

  test('A section of which everything was removed', async () => {
    const warnings = ['Pas sur la pierre.', 'Aérer.'];
    await openPassages({ ...tipExample(), warnings });
    for (const warning of warnings) {
      await touch(warning);
      await press(button('Retirer'));
      await settleLayer();
    }
    expect(template().getByRole('header', { name: 'Précautions' })).toBeVisible();
    expect(removedLines()).toHaveLength(2);
    expect(template().queryAllByTestId('fiche-warning')).toEqual([]);
  });

  test('all the ingredients and all the steps of a recipe', async () => {
    const fiche = {
      ...recipeExample(),
      ingredients: recipeExample().ingredients.slice(0, 1),
      steps: ['Servir.'],
    };
    await openPassages(fiche);
    for (const text of ['200 g spaghetti', 'Servir.']) {
      await touch(text);
      await press(button('Retirer'));
      await settleLayer();
    }
    expect(template().getByRole('header', { name: 'Ingrédients' })).toBeVisible();
    expect(template().getByRole('header', { name: 'Étapes' })).toBeVisible();
    expect(removedLines()).toHaveLength(2);
    // Nothing is left to follow, nor to buy.
    expect(template().queryByText('Pas à pas')).toBeNull();
    expect(template().queryByText(/courses/)).toBeNull();
  });

  test('the essential, the text of a section and the one of a step', async () => {
    const goal = plain(tutorialFiche().goal);
    const steps = [{ title: 'Seule étape', body: 'Le seul texte.', code: [] }];
    await openPassages({ ...tutorialFiche(), steps, extra_sections: EXTRA });
    for (const text of [goal, 'Le seul texte.', 'Son seul texte.']) {
      await touch(text);
      await press(button('Retirer'));
      await settleLayer();
    }
    expect(removedLines()).toHaveLength(3);
    for (const title of ['Objectif', 'Seule étape', 'Une section libre']) {
      expect(template().getByRole('header', { name: title })).toBeVisible();
    }
    expect(template().queryAllByTestId('fiche-step-number')).toEqual([]);

    await press(within(removedLines()[1]!).getByRole('button', { name: 'Remettre' }));
    await settle();
    expect(template().getByText('Le seul texte.')).toBeVisible();
    expect(numbers()).toEqual(['1']);
  });

  test('the note of an alternative leaves its name', async () => {
    await openPassages(resourceExample());
    await touch(/^sqlite3/);
    await press(button('Retirer'));
    await settleLayer();
    expect(template().getByText('sqlite3')).toBeVisible();
    expect(removedLines()).toHaveLength(1);
  });

  test('one that could not be removed says so, and is still there', async () => {
    const app = await openPassages(tipExample());
    await touch(SECOND);
    app.breakQueue(true);
    await press(button('Retirer'));
    await settleLayer();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(layer()).toBeNull();
    expect(template().getByText(SECOND)).toBeVisible();
    expect(removedLines()).toEqual([]);
  });
});

describe('Every action on a passage has a second way', () => {
  test('the menu offers it only on a fiche that has a passage', async () => {
    await openPassages(noteExample());
    const names = ficheMenu()
      .getAllByRole('button')
      .map((each) => String(each.props.accessibilityLabel ?? textOf(each)));
    const at = names.findIndex((name) => name.startsWith('Modifier un passage'));
    expect(names[at - 1]).toMatch(/^Modifier le titre/);
    await tearDown();

    await openPassages(undefined, { status: 'extracted', analyzed_at: null });
    expect(ficheMenu().queryByRole('button', { name: 'Modifier un passage' })).toBeNull();
  });

  test('VoiceOver does without the touch', async () => {
    const [first] = genericExample().key_points;
    const said = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    await openPassages(genericExample());
    expect(actionsOf(passage(plain(first!)))).toEqual([
      'Modifier',
      'Annoter',
      'Ajouter',
      'Retirer',
    ]);

    await chooseAction(passage(plain(first!)), 'Retirer');
    await settle();
    expect(layer()).toBeNull();
    expect(said).toHaveBeenLastCalledWith('Passage retiré');
    const [line] = removedLines();
    expect(actionsOf(line!)).toEqual(['Remettre']);
    expect(focusedActions()).toBe(line!.props.accessibilityActions);

    await chooseAction(line!, 'Remettre');
    await settle();
    expect(said).toHaveBeenLastCalledWith('Passage remis');
    expect(focusedActions()).toBe(passage(plain(first!)).props.accessibilityActions);

    await chooseAction(passage(plain(first!)), 'Modifier');
    expect(focusedFields()).toEqual(['Passage']);
    expect(layer()!.props.accessibilityViewIsModal).toBe(true);
    await typeIn('Autrement.');
    await press(button("C'est bon"));
    await settleLayer();
    expect(said).toHaveBeenLastCalledWith('Passage gardé');
    expect(focusedActions()).toBe(passage('Autrement.').props.accessibilityActions);
    expect(actionsOf(passage('Autrement.'))).toEqual([
      'Modifier',
      'Annoter',
      'Ajouter',
      'Remettre',
      'Retirer',
    ]);

    await chooseAction(passage('Autrement.'), 'Remettre');
    await settle();
    expect(said).toHaveBeenLastCalledWith('Texte de Hippo remis');
    expect(template().getByText(plain(first!))).toBeVisible();
  });

  test('for VoiceOver an ingredient is one checkbox, with the actions of its passage', async () => {
    await openPassages(recipeExample());
    const row = () => template().getByRole('checkbox', { name: '200 g spaghetti' });
    expect(row().props.accessible).toBe(true);
    expect(actionsOf(row())).toEqual(['Modifier', 'Annoter', 'Ajouter', 'Retirer']);
    await press(row());
    expect(row()).toBeChecked();
    await chooseAction(row(), 'Modifier');
    expect(fieldOf('Quantité')).not.toBeNull();
    await typeIn('250 g', 'Quantité');
    await press(button("C'est bon"));
    await settleLayer();
    // Back on the checkbox, not on the words that were lifted.
    expect(focusedActions()).toBe(
      template().getByRole('checkbox', { name: '250 g spaghetti' }).props.accessibilityActions,
    );
  });

  test('at the largest sizes the actions are whole, on several rows', async () => {
    await openPassages(tipExample());
    await rewrite(tipExample().steps[0]!, 'Tiédir.');
    await settleLayer();
    await touch('Tiédir.');
    const rows = () => within(layer()!).getAllByTestId('passage-actions-row');
    expect(rows()).toHaveLength(1);
    await press(button('Fermer'));
    await settleLayer();

    await setFontScale(3.118);
    await settle();
    await touch('Tiédir.');
    expect(rows()).toHaveLength(2);
    for (const name of ['Modifier', 'Annoter', 'Ajouter', 'Retirer', 'Remettre']) {
      expect(button(name)).toBeVisible();
    }
  });

  test('its two fields are one under the other there', async () => {
    await openPassages(recipeExample());
    await setFontScale(3.118);
    await settle();
    await startWritingOn('200 g spaghetti');
    expect(styleOf(screen.getByTestId('passage-fields')).flexDirection).toBe('column');
  });

  test('its form stays in its room there, and the field written in is seen', async () => {
    await openPassages(recipeExample());
    await setFontScale(3.118);
    await settle();
    await startWritingOn('200 g spaghetti');
    await moveKeyboard(336);
    const scroll = screen.getByTestId('passage-form-scroll');
    const most = Number(styleOf(scroll).maxHeight);
    expect(most).toBeGreaterThan(44);
    const layOut = async (view: Parameters<typeof fireEvent>[0], y: number, height: number) =>
      fireEvent(view, 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height } } });
    // What iOS makes of it: a label of 50 points over each field.
    for (const label of within(scroll).getAllByText(/^(Quantité|Ingrédient)$/)) {
      await layOut(label, 0, 50);
    }
    const { maxHeight } = styleOf(fieldOf('Ingrédient')!);
    // A field is whole on the screen with its label.
    expect(Number(maxHeight)).toBe(Math.max(most - 50 - 4, 44));
    const { scrollTo } = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } })
      .prototype;
    const [first, second] = within(scroll).getAllByTestId('passage-field');
    await layOut(within(scroll).getByTestId('passage-fields'), 40, 2 * most);
    await layOut(first!, 0, most);
    await layOut(second!, most + 8, most);
    scrollTo.mockClear();
    await fireEvent(fieldOf('Ingrédient')!, 'focus');
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 40 + most + 8, animated: true });
    await fireEvent(fieldOf('Quantité')!, 'focus');
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 40, animated: true });
  });

  test('« Modifier un passage » is away while one is written', async () => {
    await openPassages(tipExample());
    await chooseFromMenu('Modifier un passage');
    expect(layer()).not.toBeNull();
    await press(button('Modifier'));
    expect(screen.queryByTestId('fiche-menu')).toBeNull();
  });
});
