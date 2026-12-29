// The title of a fiche, changed by its user (RG-163, item-title design D6, D7), on the app's real routes.
// What moves is in `titleMotion.test.tsx`.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import {
  aTitled,
  button,
  field,
  HIPPO,
  layer,
  mark,
  MINE,
  mine,
  openTitled,
  settleLayer,
  startWriting,
  stroke,
  titleHeading,
  titleShown,
  titlesWritten,
  touchTitle,
  type,
} from '@/features/fiche/__fixtures__/titleChange';
import { focusedFields, forgetFocusedFields } from '@/features/fiche/__fixtures__/passageChange';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  chooseFromMenu,
  ficheMenu,
  goBack,
  layOutFiche,
  press,
  pressAlertButton,
  scrollFiche,
  settle,
  styleOf,
  topTitle,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings } from '@/testing/settings';
import * as haptics from '@/ui/haptics';

const ABANDON = 'Abandonner tes changements ?';
const questions = () => alertsShown().map(({ title }) => title);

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

const ficheIsDrawn = () =>
  screen.queryByTestId('fiche-header', { includeHiddenElements: true }) !== null;

describe('The title is changed from the fiche', () => {
  test('The title is touched, then changed', async () => {
    const app = await openTitled();

    await touchTitle();
    expect(within(layer()!).getByText(HIPPO)).toBeVisible();
    // The one in the fiche leaves its place to it.
    expect(styleOf(titleHeading()).opacity).toBe(0);
    // Hippo's: nothing to put back.
    expect(screen.queryByRole('button', { name: 'Remettre' })).toBeNull();

    await press(button('Modifier'));
    expect(field()!.props.value).toBe(HIPPO);
    await type('  Le pain\ndu  dimanche ');
    await press(button("C'est bon"));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(titleShown()).toBe(MINE);
    expect(styleOf(titleHeading()).opacity).not.toBe(0);
    expect(mark()).toBeVisible();
    expect(await titlesWritten(app)).toEqual([MINE]);
    expect(questions()).toEqual([]);
  });

  test('the finger feels it lift, then kept', async () => {
    const [lifts, keeps] = [jest.spyOn(haptics, 'tick'), jest.spyOn(haptics, 'success')];
    await openTitled();
    await startWriting();
    expect(lifts).toHaveBeenCalledTimes(1);
    await type(MINE);
    expect(keeps).not.toHaveBeenCalled();
    await press(button("C'est bon"));
    expect(keeps).toHaveBeenCalledTimes(1);
    await settleLayer();
    // Not lifted by a finger.
    await chooseFromMenu('Modifier le titre');
    expect(lifts).toHaveBeenCalledTimes(1);
  });

  test('Touching elsewhere changes nothing', async () => {
    const app = await openTitled();
    await touchTitle();

    await press(button('Fermer'));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(titleShown()).toBe(HIPPO);
    expect(await titlesWritten(app)).toEqual([]);
  });

  test('A blank title cannot be kept', async () => {
    const app = await openTitled();
    await startWriting();

    for (const blank of ['', ' \n\u00a0']) {
      await type(blank);
      expect(button("C'est bon")).toBeDisabled();
      await fireEvent(field()!, 'submitEditing', { nativeEvent: { text: blank } });
      await settle();
      expect(field()!.props.value).toBe(blank);
    }
    expect(await titlesWritten(app)).toEqual([]);

    await type('a'.repeat(1_001));
    expect(button("C'est bon")).toBeDisabled();
  });

  test('Leaving with words not kept asks first', async () => {
    const app = await openTitled();
    await startWriting();

    // Unchanged words are dropped without asking.
    await press(button('Annuler'));
    await settleLayer();
    expect(layer()).toBeNull();
    expect(questions()).toEqual([]);

    await startWriting();
    await type(MINE);
    await press(button('Annuler'));
    expect(questions()).toEqual([ABANDON]);
    await pressAlertButton('Continuer');
    expect(field()!.props.value).toBe(MINE);
    await press(button('Annuler'));
    await pressAlertButton('Abandonner');
    await settleLayer();
    expect(layer()).toBeNull();
    expect(titleShown()).toBe(HIPPO);

    // Going back too, by the button of the bar or the gesture.
    await startWriting();
    await type(MINE);
    await goBack();
    expect(questions()).toEqual([ABANDON, ABANDON, ABANDON]);
    await pressAlertButton('Continuer');
    expect(app.pathname()).toBe(`/item/${app.item.id}`);
    expect(field()!.props.value).toBe(MINE);
    await goBack();
    await pressAlertButton('Abandonner');
    expect(app.pathname()).toBe('/list');
    expect(await titlesWritten(app)).toEqual([]);
  });

  test('going back with unchanged words asks nothing', async () => {
    const app = await openTitled();
    await startWriting();

    await goBack();

    expect(questions()).toEqual([]);
    expect(app.pathname()).toBe('/list');
  });

  test('The menu opens the field', async () => {
    await openTitled();

    await chooseFromMenu('Modifier le titre');

    expect(field()!.props.value).toBe(HIPPO);
    expect(focusedFields()).toEqual(['Titre']);
    // Nothing else of the fiche is done meanwhile.
    expect(screen.queryByTestId('fiche-menu')).toBeNull();
    await press(button('Annuler'));
    await settleLayer();
    expect(ficheMenu().getByRole('button', { name: 'Modifier le titre' })).toBeVisible();
  });

  test('A title that could not be kept is not lost', async () => {
    const app = await openTitled();
    await startWriting();
    await type(MINE);
    app.breakQueue(true);

    await press(button("C'est bon"));
    await settleLayer();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(field()!.props.value).toBe(MINE);

    app.breakQueue(false);
    await press(button("C'est bon"));
    await settleLayer();
    expect(titleShown()).toBe(MINE);
    expect(await titlesWritten(app)).toEqual([MINE]);
  });

  test('the return key keeps the last correction of iOS, told in the same turn', async () => {
    const app = await openTitled();
    await startWriting();
    await type('Le pain du dimanch');
    const input = field()!;
    await act(async () => {
      input.props.onChangeText(MINE);
      input.props.onSubmitEditing({ nativeEvent: { text: MINE } });
    });
    await settleLayer();

    expect(await titlesWritten(app)).toEqual([MINE]);
    expect(titleShown()).toBe(MINE);
  });

  test('Words typed outlive what they are written over', async () => {
    const app = await openTitled();
    await startWriting();
    await type(MINE);

    app.breakCopy(true);
    await act(async () => app.engine.tellScreens());
    await settle();
    expect(ficheIsDrawn()).toBe(false);
    expect(field()!.props.value).toBe(MINE);
    app.breakCopy(false);
    await app.syncs({ items: [{ ...app.item, title: 'Pain au levain' }] });
    expect(titleShown()).toBe('Pain au levain');
    expect(field()!.props.value).toBe(MINE);
    expect(questions()).toEqual([]);

    await app.syncs({ deletedItems: [app.item.id] }, 'T10');
    expect(ficheIsDrawn()).toBe(false);
    expect(field()!.props.value).toBe(MINE);
    await press(button("C'est bon"));
    await settleLayer();
    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(field()!.props.value).toBe(MINE);
    expect(await titlesWritten(app)).toEqual([]);
  });

  test('one question at a time', async () => {
    await openTitled();
    await startWriting();
    await type(MINE);
    const cancel = button('Annuler');
    await act(async () => {
      cancel.props.onClick({ nativeEvent: {} });
      cancel.props.onClick({ nativeEvent: {} });
    });
    expect(questions()).toEqual([ABANDON]);
    await pressAlertButton('Continuer');
    await press(button('Annuler'));
    expect(questions()).toEqual([ABANDON, ABANDON]);
  });

  test('going back right after « C’est bon » asks nothing: the title is kept', async () => {
    const app = await openTitled();
    await startWriting();
    await type(MINE);
    // The fiche does not show it yet.
    app.breakCopy(true);
    await press(button("C'est bon"));
    expect(await titlesWritten(app)).toEqual([MINE]);
    expect(layer()).not.toBeNull();

    await goBack();
    expect(questions()).toEqual([]);
    expect(app.pathname()).toBe('/list');
  });

  test('two quick presses keep it once, and the return key keeps it', async () => {
    const app = await openTitled();
    await startWriting();
    await type(MINE);
    // One line only: the key keeps, and never goes to another line.
    expect(field()!.props.submitBehavior).toBe('submit');
    const [keep, submit] = [button("C'est bon"), field()!];
    await act(async () => {
      keep.props.onClick({ nativeEvent: {} });
      keep.props.onClick({ nativeEvent: {} });
      submit.props.onSubmitEditing({ nativeEvent: { text: MINE } });
    });
    await settleLayer();

    expect(titleShown()).toBe(MINE);
    expect(await titlesWritten(app)).toEqual([MINE]);

    await startWriting();
    await type('Autre pain');
    await fireEvent(field()!, 'submitEditing', { nativeEvent: { text: 'Autre pain' } });
    await settleLayer();
    expect(titleShown()).toBe('Autre pain');
  });

  test('the same words, or those of Hippo, are no title of the user', async () => {
    const app = await openTitled({ ...mine, given_title: 'Pain  sans pétrissage' });
    await startWriting();
    await type(` ${MINE}`);
    await press(button("C'est bon"));
    await settleLayer();
    expect(await titlesWritten(app)).toEqual([]);

    await startWriting();
    await type(HIPPO);
    await press(button("C'est bon"));
    await settleLayer();
    expect(await titlesWritten(app)).toEqual([null]);
    expect(titleShown()).toBe('Pain  sans pétrissage');
    expect(mark()).toBeNull();
  });

  test('a sync that changes the title leaves the words typed alone', async () => {
    const app = await openTitled();
    await startWriting();
    await type('Le pain du');

    await app.syncs({ items: [{ ...app.item, title: 'Pain au levain' }] });
    expect(titleShown()).toBe('Pain au levain');
    expect(field()!.props.value).toBe('Le pain du');

    await type(MINE);
    await press(button("C'est bon"));
    await settleLayer();
    expect(titleShown()).toBe(MINE);
    await press(mark()!);
    expect(screen.getByText(/Pain au levain/)).toBeVisible();
  });

  test('a change of the text size closes the layer, and asks before it drops words', async () => {
    await openTitled();
    await touchTitle();
    await setFontScale(1.2);
    await settle();
    expect(layer()).toBeNull();

    await startWriting();
    await setFontScale(1);
    await settle();
    expect(layer()).toBeNull();
    expect(questions()).toEqual([]);

    await startWriting();
    await type(MINE);
    await setFontScale(1.2);
    await settle();
    expect(questions()).toEqual([ABANDON]);
    await pressAlertButton('Continuer');
    expect(field()!.props.value).toBe(MINE);
    await setFontScale(1);
    await settle();
    await pressAlertButton('Abandonner');
    await settle();
    expect(layer()).toBeNull();
    expect(titleShown()).toBe(HIPPO);
  });

  test('a long press selects the text, and lifts nothing', async () => {
    await openTitled();
    const text = within(titleHeading()).getByText(HIPPO);
    expect(text.props.selectable).toBe(true);

    await fireEvent(text, 'longPress');
    await settle();

    expect(layer()).toBeNull();
  });

  test('the title of the native bar follows', async () => {
    await openTitled();
    await layOutFiche({ templateBottom: 3_000, titleBottom: 120 });
    await scrollFiche(600);
    expect(topTitle('library')).toBe(HIPPO);

    await chooseFromMenu('Modifier le titre');
    await type(MINE);
    await press(button("C'est bon"));
    await settleLayer();

    expect(topTitle('library')).toBe(MINE);
  });

  test('a fiche opened from the review has it too, its bar away meanwhile', async () => {
    const item = aTitled({ read_status: 'to_read', read_progress: 0, read_at: null });
    await showReview(aReview({ items: [item] }), {
      content: copyWithBlock({ items: [item] }),
    });
    await press(itemCard()!);
    await settle();
    expect(screen.getByRole('button', { name: 'Bien rangé' })).toBeVisible();

    await startWriting();
    expect(screen.queryByRole('button', { name: 'Bien rangé' })).toBeNull();
    await type(MINE);
    await press(button("C'est bon"));
    await settleLayer();

    expect(titleShown()).toBe(MINE);
    expect(screen.getByRole('button', { name: 'Bien rangé' })).toBeVisible();
  });

  test('an item without a fiche has a title of its own as well', async () => {
    const app = await openTitled({ status: 'extracted', fiche: undefined, analyzed_at: null });
    await startWriting();
    await type(MINE);
    await press(button("C'est bon"));
    await settleLayer();

    expect(titleShown()).toBe(MINE);
    expect(await titlesWritten(app)).toEqual([MINE]);
  });
});

describe('A title of the user says so', () => {
  test('The title of Hippo is one touch away', async () => {
    const app = await openTitled(mine);
    expect(stroke()).not.toBeNull();
    expect(screen.queryByText(new RegExp(HIPPO))).toBeNull();

    await press(mark()!);
    // Beside the title lifted: nothing of the fiche is pushed.
    expect(within(layer()!).getByLabelText(`Hippo avait écrit, ${HIPPO}`)).toBeVisible();
    await press(button('Remettre'));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(titleShown()).toBe(HIPPO);
    expect(mark()).toBeNull();
    expect(stroke()).toBeNull();
    expect(await titlesWritten(app)).toEqual([null]);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      `Titre de Hippo remis : ${HIPPO}`,
    );
  });

  test('« Remettre » is beside the title lifted too', async () => {
    const app = await openTitled(mine);
    await touchTitle();

    await press(button('Remettre'));
    await settleLayer();

    expect(layer()).toBeNull();
    expect(titleShown()).toBe(HIPPO);
    expect(await titlesWritten(app)).toEqual([null]);
  });

  test('« Remettre » that could not be kept says so', async () => {
    const app = await openTitled(mine);
    await press(mark()!);
    app.breakQueue(true);

    await press(button('Remettre'));
    await settleLayer();

    expect(questions()).toEqual(['Enregistrement impossible']);
    expect(layer()).toBeNull();
    expect(titleShown()).toBe(MINE);
  });

  test('A title of Hippo has no mark', async () => {
    await openTitled();
    expect(mark()).toBeNull();
    expect(stroke()).toBeNull();
  });

  test('An older server says nothing of its title', async () => {
    const { given_title: _, ...older } = aTitled();
    await openTitled({ ...older, given_title: undefined } as unknown as Partial<Item>);
    expect(titleShown()).toBe(HIPPO);
    expect(mark()).toBeNull();
    expect(stroke()).toBeNull();
  });
});

describe('Without looking at the screen', () => {
  test('VoiceOver changes the title', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await openTitled();
    expect(actionsOf(titleHeading())).toContain('Modifier le titre');

    await chooseAction(titleHeading(), 'Modifier le titre');
    expect(focusedFields()).toEqual(['Titre']);
    // What is under the layer is not read.
    expect(layer()!.props.accessibilityViewIsModal).toBe(true);
    expect(screen.queryByRole('header', { name: HIPPO })).toBeNull();

    await type(MINE);
    await press(button("C'est bon"));
    await settleLayer();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      `Titre gardé : ${MINE}`,
    );
    expect(screen.getByRole('header', { name: MINE })).toBeVisible();
    expect(jest.mocked(AccessibilityInfo.sendAccessibilityEvent)).toHaveBeenLastCalledWith(
      expect.anything(),
      'focus',
    );
  });

  test('the scrub of VoiceOver puts the title back, and asks when words changed', async () => {
    await openTitled();
    await touchTitle();
    await fireEvent(layer()!, 'accessibilityEscape');
    await settleLayer();
    expect(layer()).toBeNull();

    await startWriting();
    await type(MINE);
    await fireEvent(layer()!, 'accessibilityEscape');
    expect(questions()).toEqual([ABANDON]);
  });
});
