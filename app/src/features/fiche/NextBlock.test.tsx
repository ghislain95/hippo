// « Et maintenant ? » at the bottom of a fiche (fiche-end design D3, D4; RG-162, RG-77, RG-78, RG-100):
// what is done with the fiche, and the one to read next. On the app's real routes, a real copy and a real
// queue; every title is fictitious.
import { screen, within } from 'expo-router/testing-library';

import { toastText } from '@/features/edition/__fixtures__/edition';
import {
  accepted,
  aFiche,
  FIVE,
  layOut,
  ONE,
  read,
  scrollTo,
} from '@/features/fiche/__fixtures__/ending';
import { openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { cardOf, pileTitles, queued, unanswered } from '@/features/today/__fixtures__/reading';
import {
  allTexts,
  ficheProgress,
  goBack,
  inTab,
  inTop,
  press,
  renderApp,
  scrollCommands,
  settle,
  styleOf,
  textOf,
  topTitle,
  type App,
  type Host,
} from '@/testing/renderApp';
import { resetSettings } from '@/testing/settings';
import { symbolsOf } from '@/ui/__fixtures__/state';
import tokens from '@/ui/theme/tokens.json';

const HEADING = 'Et maintenant ?';
const NEXT = 'À lire ensuite';

/** Three items to read, the newest first, each with its fiche. */
const three = (overrides: Partial<Item> = {}): Item[] =>
  ['Les marées', 'Les phares', 'Les ports'].map((title, index) =>
    aFiche(FIVE, {
      title,
      reading_minutes: 4 + index,
      created_at: `2026-11-${20 - index}T09:00:00Z`,
      ...overrides,
    }),
  );

const block = () => screen.queryByTestId('next-block');
const inBlock = () => within(screen.getByTestId('next-block'));
const action = (name: string) => inBlock().getByRole('button', { name });
const actionNames = () =>
  inBlock()
    .getAllByRole('button')
    .map(({ props }) => String(props.accessibilityLabel ?? ''));
const nextFiche = () => inBlock().queryByRole('button', { name: /^À lire ensuite/ });
const isDone = (button: Host) => button.props.accessibilityState?.selected === true;
/** What is written in the app, in the order of the screen. */
const written = () => allTexts(inTop('today').getByTestId('fiche-scroll')).map(textOf);
const bodies = async (app: App) => (await queued(app)).map(({ body }) => body);

beforeEach(async () => {
  resetSettings();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('« Et maintenant ? » ends a fiche', () => {
  test('Et maintenant offers what to do with the fiche', async () => {
    const app = await renderApp({
      content: { items: [aFiche(FIVE, { analysis_cost_micro_usd: 1_400 })] },
      ...unanswered,
    });
    await press(cardOf('Conférence Go'));
    await scrollTo(await layOut());

    // After all there is to read, before what is said of the fiche itself.
    const texts = written();
    const at = (text: string | RegExp) =>
      texts.findIndex((one) => (typeof text === 'string' ? one === text : text.test(one)));
    expect(at("L'original")).toBeLessThan(at(HEADING));
    expect(at(HEADING)).toBeLessThan(at('Garder à lire'));
    expect(at('Garder à lire')).toBeLessThan(at(/^Coût de l'analyse/));
    expect(inBlock().getByRole('header', { name: HEADING })).toBeVisible();
    expect(actionNames()).toEqual(['Épingler', 'Annoter', 'Garder à lire']);
    expect(isDone(action('Épingler'))).toBe(false);

    expect(symbolsOf(action('Épingler'))).toEqual(['pin']);
    const ground = styleOf(action('Épingler')).backgroundColor;
    expect(ground).toBe(tokens.colors.light.soft);
    await press(action('Épingler'));
    await settle();
    expect(isDone(action('Épingler'))).toBe(true);
    // Not by its colour alone: its icon is filled.
    expect(symbolsOf(action('Épingler'))).toEqual(['pin.fill']);
    expect(styleOf(action('Épingler')).backgroundColor).toBe(tokens.colors.light.accent);
    expect(screen.getByTestId('fiche-header')).toHaveTextContent(/Épinglé/);

    await press(action('Épingler'));
    await settle();
    expect(isDone(action('Épingler'))).toBe(false);
    expect((await bodies(app)).at(-1)).toMatchObject({ is_pinned: false });

    await press(action('Annoter'));
    expect(app.pathname()).toMatch(/^\/annotations\//);
  });

  test('Garder à lire puts the item back', async () => {
    const app = await renderApp({ content: { items: three() }, ...unanswered });
    const order = await pileTitles();
    expect(order).toEqual(['Les marées', 'Les phares', 'Les ports']);
    await press(cardOf('Les marées'));
    const end = await layOut();
    await scrollTo(end);
    await settle();
    expect(isDone(action('Garder à lire'))).toBe(false);

    await press(action('Garder à lire'));
    await settle();
    expect(isDone(action('Garder à lire'))).toBe(true);
    // Nothing is recorded any more.
    await scrollTo(end - 900);
    await settle(6_000);
    await goBack();
    await settle();

    expect(await pileTitles()).toEqual(order);
    expect(inTab('today').queryByText('Reprendre la lecture')).toBeNull();
    expect((await bodies(app)).at(-1)).toEqual({ read_status: 'to_read' });
  });

  test('« Garder à lire » pressed again marks it read', async () => {
    await renderApp({ content: { items: three() }, ...unanswered });
    await press(cardOf('Les marées'));
    await scrollTo(await layOut());
    await press(action('Garder à lire'));
    await settle();
    await press(action('Garder à lire'));
    await settle();
    expect(isDone(action('Garder à lire'))).toBe(false);
    await goBack();
    await settle();
    expect(await pileTitles()).toEqual(['Les phares', 'Les ports']);
  });

  test('The next fiche is the first of À lire', async () => {
    const app = await renderApp({ content: { items: three() }, ...unanswered });
    await press(cardOf('Les marées'));
    await scrollTo(await layOut());

    const fiche = () => screen.getByTestId('fiche-scroll');
    const left = fiche();
    expect(fiche()).toBe(left);
    expect(ficheProgress()).toBe(100);
    expect(topTitle('today')).toBe('Les marées');
    const next = nextFiche()!;
    expect(next.props.accessibilityLabel).toBe('À lire ensuite, Les phares, 5 min');
    expect(allTexts(next).map(textOf)).toEqual([`${NEXT} · 5\u00a0min`, 'Les phares']);
    scrollCommands();
    await press(next);
    await settle();

    const shown = inTop('today');
    expect(shown.getByTestId('fiche-header')).toHaveTextContent(/Les phares/);
    // Another screen, not the same one with another item: it starts at its top, where nothing is read
    // and its title is not in the bar yet.
    expect(fiche()).not.toBe(left);
    expect(ficheProgress()).toBe(0);
    expect(topTitle('today')).not.toBe('Les phares');
    expect(scrollCommands()).toEqual([]);
    expect(screen.queryByRole('button', { name: /^Reprendre à/ })).toBeNull();
    // The one that is left is read: the third one follows.
    expect(nextFiche()!.props.accessibilityLabel).toMatch(/Les ports/);

    await goBack();
    await settle();
    expect(app.pathname()).toBe('/');
  });

  test('Nothing else to read', async () => {
    await renderApp({
      content: {
        items: [
          aFiche(FIVE, { title: 'Les marées' }),
          aFiche(FIVE, {
            title: 'Les phares',
            fiche: undefined,
            status: 'extracted',
            analyzed_at: null,
            content_ok: null,
          }),
        ],
      },
      ...unanswered,
    });
    await press(cardOf('Les marées'));
    await scrollTo(await layOut());
    expect(actionNames()).toEqual(['Épingler', 'Annoter', 'Garder à lire']);
    expect(nextFiche()).toBeNull();
    // Kept to read, it is the only one of « À lire »: not offered after itself.
    await press(action('Garder à lire'));
    await settle();
    expect(nextFiche()).toBeNull();
  });

  test("At the largest text sizes J'ai lu is in the block", async () => {
    await setFontScale(1.786);
    const app = await renderApp({ content: { items: three() }, ...unanswered });
    await press(inTab('today').getByRole('button', { name: /^Les marées, / }));
    await scrollTo(await layOut());

    const buttons = inBlock().getAllByRole('button');
    expect(buttons.map((button) => textOf(allTexts(button).at(-1)!))).toEqual([
      "J'ai lu",
      'Épingler',
      'Annoter',
      'Garder à lire',
      'Les phares',
    ]);
    // One under the other: none is in a row, and none of its texts is on a line of its own only.
    for (const button of buttons) {
      for (let view = button.parent; view !== block(); view = view!.parent) {
        expect(styleOf(view!).flexDirection).not.toBe('row');
      }
      for (const text of allTexts(button)) {
        expect(text.props.numberOfLines).toBeUndefined();
      }
    }
    // Nothing floats from side to side over the fiche.
    expect(screen.queryByTestId(/^fiche-(reading|finish)-bar$/)).toBeNull();
    expect(screen.getAllByRole('button', { name: "J'ai lu" })).toHaveLength(1);

    await press(action("J'ai lu"));
    await settle();
    expect(app.pathname()).toBe('/');
    expect(toastText()).toBe('Lu.');
  });

  test('The Sommaire does not list Et maintenant', async () => {
    await openFiche([aFiche(FIVE.slice(0, 3))], accepted);
    await layOut(FIVE.slice(0, 3));
    expect(block()).toBeTruthy();
    await press(screen.getByRole('button', { name: /^Sommaire, 3 sections/ }));
    const sheet = within(screen.getByTestId('contents-scroll'));
    expect(sheet.getAllByText(/./).length).toBeGreaterThan(3);
    expect(sheet.queryByText(/Et maintenant/)).toBeNull();
  });

  test('the three icons are on one line, whatever the lines of their words', async () => {
    await setFontScale(1.35);
    await openFiche([aFiche()], accepted);
    const names = ['Épingler', 'Annoter', 'Garder à lire'];
    const placed = names.map((name) => {
      const { justifyContent } = styleOf(action(name));
      const { paddingVertical } = styleOf(within(action(name)).getByTestId('choice-face'));
      return { justifyContent, paddingVertical };
    });
    expect(placed).toEqual(
      names.map(() => ({ justifyContent: 'flex-start', paddingVertical: tokens.spacing.lg })),
    );
  });

  test('a fiche already read offers the same, and is not in its own way', async () => {
    const [first, ...others] = three();
    await openFiche([{ ...first!, ...read, fiche: aFiche(ONE).fiche }, ...others], accepted);
    await layOut(ONE);
    expect(actionNames().slice(0, 3)).toEqual(['Épingler', 'Annoter', 'Garder à lire']);
    expect(nextFiche()!.props.accessibilityLabel).toMatch(/Les phares/);
  });
});
