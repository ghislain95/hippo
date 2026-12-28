// « J'ai lu » at the bottom of a fiche (fiche-end design D1, D2; RG-162, RG-75, RG-76, RG-102): what it
// writes, what « Annuler » gives back, how it closes the fiche, and the button that opens at its end. On
// the app's real routes, a real copy and a real queue; every title is fictitious.
import { act, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import {
  accepted,
  aFiche,
  FIVE,
  goToBackground,
  inProgress,
  IPHONE,
  layOut,
  layOutBar,
  ONE,
  read,
  scrollTo,
  TITLE,
} from '@/features/fiche/__fixtures__/ending';
import { openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import { cardOf, frontTitle, queued, unanswered } from '@/features/today/__fixtures__/reading';
import { readingServer } from '@/testing/readingServer';
import {
  alertsShown,
  actionsOf,
  chooseAction,
  chooseFromMenu,
  ficheProgress,
  goBack,
  inTab,
  inTop,
  layOutFiche,
  listedTitles,
  press,
  renderApp,
  screenText,
  settle,
  styleOf,
  type App,
  type Host,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings } from '@/testing/settings';
import tokens from '@/ui/theme/tokens.json';

const hidden = { includeHiddenElements: true };
const LABEL = "J'ai lu";
/** The height of the bar of a fiche at the usual text size, above the home indicator. */
const BAR = 52;

/** How far from the top the fiche of these sections is read this far. */
const at = (progress: number, end: number) => progress * (end - 800 + BAR);

const buttons = () => screen.queryAllByRole('button', { name: LABEL });
const pressRead = () => press(screen.getByRole('button', { name: LABEL }));
const resumed = () => {
  const [card] = inTab('today').queryAllByRole('button', { name: /^Reprendre la lecture, / });
  return card === undefined ? null : String(card.props.accessibilityLabel);
};
/** Opens the fiche of « Reprendre la lecture ». */
const openResumed = () =>
  press(inTab('today').getByRole('button', { name: /^Reprendre la lecture, / }));

const progressBodies = (app: App) =>
  app.writes.requests.filter(({ path }) => path.endsWith('/progress')).map(({ body }) => body);

/** Presses made before the screen drew anything of the first one, as a quick finger does. */
const pressTwice = (button: Host) =>
  act(async () => {
    button.props.onClick({ nativeEvent: {} });
    button.props.onClick({ nativeEvent: {} });
  });

async function replayed(app: App): Promise<void> {
  app.engine.requestReplay();
  await settle();
  await settle();
}

/** Whether the button is the ink « J'ai lu », its text whole, or round with its check. */
function shape(button: Host = screen.getByRole('button', { name: LABEL })): 'open' | 'round' {
  const ink = within(button).getByTestId('finish-ink', hidden);
  const { opacity } = styleOf(ink);
  expect([0, 1]).toContain(opacity);
  expect(within(ink).getByText(LABEL, hidden)).toBeTruthy();
  return opacity === 1 ? 'open' : 'round';
}
/** iOS lays « J'ai lu » out in ink: its text and its check take this width. */
const layOutWords = async (width: number) =>
  act(async () =>
    screen
      .getByTestId('finish-ink-room', hidden)
      .props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: BAR } } }),
  );

beforeEach(async () => {
  resetSettings();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe("« J'ai lu » closes the fiche", () => {
  test("J'ai lu closes the fiche and forgets its place", async () => {
    const held = readingServer(aFiche(FIVE, { ...inProgress, read_progress: 0.2 }));
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });
    await openResumed();
    const end = await layOut();
    await scrollTo(at(0.4, end));
    expect(ficheProgress()).toBe(40);

    await pressRead();
    await settle();
    expect(app.pathname()).toBe('/');
    expect(toastText()).toBe('Lu.');
    expect(resumed()).toBeNull();
    expect(inTab('today').queryByText('Reprendre la lecture')).toBeNull();

    // Neither the timer, nor the fiche that closes, nor the app that is left records a place after it.
    await settle(6_000);
    await goToBackground();
    await replayed(app);
    expect(progressBodies(app)).toEqual([
      { read_progress: expect.closeTo(0.4, 2) },
      { read_progress: expect.closeTo(0.4, 2), read_status: 'read' },
    ]);
    expect(held.item().read_status).toBe('read');
    expect(resumed()).toBeNull();
  });

  test('Annuler gives the place back', async () => {
    const held = readingServer(aFiche(FIVE, { ...inProgress, read_progress: 0.2 }));
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });
    await openResumed();
    const end = await layOut();
    await scrollTo(at(0.4, end));
    // The copy does not know this place yet: it is told every five seconds.
    await pressRead();
    await settle();
    await settle();
    await pressUndo();
    await settle();

    expect(resumed()).toMatch(new RegExp(`^Reprendre la lecture, ${TITLE}, .*laissé à 40 %$`));
    await replayed(app);
    expect(held.item().read_status).toBe('in_progress');
    expect(held.item().read_progress).toBeCloseTo(0.4, 2);
  });

  test('Annuler puts back an item that was to read', async () => {
    const held = readingServer(aFiche());
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });
    await press(cardOf(TITLE));
    await scrollTo(await layOut());
    await settle();
    await pressRead();
    // The mascot jumps first, then « Annuler » waits for a second touch to be over.
    await settle(1_500);
    expect(app.pathname()).toBe('/');
    expect(toastText()).toBe('Lu.');
    expect(frontTitle()).toBeNull();

    await pressUndo();
    await settle();
    expect(frontTitle()).toBe(TITLE);
    await replayed(app);
    expect(held.item()).toMatchObject({ read_status: 'to_read', read_progress: 0 });
  });

  test('an item opened before its analysis is put back too', async () => {
    const item = aFiche();
    const waiting = { ...item, fiche: undefined, status: 'extracted', analyzed_at: null } as const;
    const app = await openFiche([{ ...waiting, content_ok: null }], unanswered);
    expect(buttons()).toEqual([]);
    await app.syncs({ items: [item] });
    await layOut();
    await pressRead();
    await settle(1_500);
    expect(toastText()).toBe('Lu.');

    await pressUndo();
    await settle();
    expect((await queued(app)).map(({ body }) => body).at(-1)).toEqual({ read_status: 'to_read' });
  });

  test('Annuler puts back an item kept to read', async () => {
    const app = await renderApp({
      content: { items: [aFiche(FIVE, inProgress)] },
      ...unanswered,
    });
    await openResumed();
    await layOut();
    await press(
      within(screen.getByTestId('next-block')).getByRole('button', { name: 'Garder à lire' }),
    );
    await settle();
    await pressRead();
    await settle(1_500);
    expect(app.pathname()).toBe('/');
    expect(toastText()).toBe('Lu.');
    expect(frontTitle()).toBeNull();

    await pressUndo();
    await settle();
    expect(frontTitle()).toBe(TITLE);
    expect(resumed()).toBeNull();
  });

  test('« Garder à lire » undone leaves nothing to give back', async () => {
    await renderApp({ content: { items: [aFiche(FIVE, inProgress)] }, ...unanswered });
    await openResumed();
    await layOut();
    const keep = () =>
      within(screen.getByTestId('next-block')).getByRole('button', { name: 'Garder à lire' });
    await press(keep());
    await settle();
    expect(keep()).toBeSelected();
    await press(keep());
    await settle();
    expect(keep()).not.toBeSelected();
    await pressRead();
    await settle(1_500);
    expect(toastText()).toBeNull();
    expect(frontTitle()).toBeNull();
    expect(resumed()).toBeNull();
  });

  test('A fiche already finished closes without a message', async () => {
    const held = readingServer(aFiche(FIVE, read));
    const app = await openFiche([held.item()], held.options);
    await layOut();
    await pressRead();
    await settle();

    expect(app.pathname()).not.toMatch(/^\/item\//);
    expect(listedTitles()).toEqual([TITLE]);
    expect(toastText()).toBeNull();
    await replayed(app);
    expect(held.item().read_at).toBe(read.read_at);
    expect(held.item().read_status).toBe('read');
  });

  test("J'ai lu works without network", async () => {
    const held = readingServer(aFiche(FIVE, inProgress));
    const app = await renderApp({ content: { items: [held.item()] }, ...unanswered });
    await openResumed();
    await layOut();
    await pressRead();
    await settle();

    expect(app.pathname()).toBe('/');
    expect(resumed()).toBeNull();
    expect((await queued(app)).map(({ body }) => body)).toEqual([{ read_status: 'read' }]);

    app.writes.networkOff = false;
    held.options.writes(app.writes);
    held.options.server(app.server);
    await replayed(app);
    expect(progressBodies(app)).toContainEqual({ read_status: 'read' });
    expect(held.item().read_status).toBe('read');
  });

  test("Two presses on J'ai lu close one screen", async () => {
    const other = aFiche(FIVE, { title: 'Orane sur un NAS' });
    const first: Item = {
      ...aFiche(FIVE, read),
      related: [{ item_id: other.id, relation: 'completed_by', adds: 'Donne la commande.' }],
    };
    const app = await openFiche([first, other], accepted);
    await press(screen.getByRole('button', { name: /^Complétée par Orane sur un NAS/ }));
    await settle();
    expect(app.pathname()).toBe(`/item/${other.id}`);

    await pressTwice(inTop('library').getByRole('button', { name: LABEL }));
    await settle();
    await settle();
    expect(app.pathname()).toBe(`/item/${first.id}`);
  });

  test('A write that cannot be kept leaves the fiche open', async () => {
    const item = aFiche(FIVE, inProgress);
    const queue = { broken: false };
    const app = await openFiche([item], {
      ...unanswered,
      openQueue: async (db) => {
        const { db: faulty, faults } = faultyDb(db);
        faults.beforeWrite = () => {
          if (queue.broken) {
            throw new Error('Injected failure');
          }
        };
        return faulty;
      },
    });
    const end = await layOut();
    queue.broken = true;
    await pressRead();
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(toastText()).toBeNull();
    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);

    // The reading goes on being recorded, and the button still answers.
    queue.broken = false;
    await scrollTo(at(0.6, end));
    await settle(6_000);
    expect((await queued(app)).map(({ body }) => body)).toEqual([
      { read_progress: expect.closeTo(0.6, 2) },
    ]);
    await pressRead();
    await settle();
    expect(app.pathname()).not.toBe(`/item/${item.id}`);
  });

  test('opened by a link, it leaves the first screen of its tab', async () => {
    const item = aFiche(FIVE, inProgress);
    const app = await renderApp({
      content: { items: [item] },
      initialUrl: `/item/${item.id}`,
      ...accepted,
    });
    await layOut();
    await pressRead();
    await settle();
    expect(app.pathname()).toBe('/');
  });

  test('a refused write does not record again what « Marquer comme non lu » stopped', async () => {
    const item = aFiche(FIVE, inProgress);
    const queue = { broken: false };
    const app = await openFiche([item], {
      ...unanswered,
      openQueue: async (db) => {
        const { db: faulty, faults } = faultyDb(db);
        faults.beforeWrite = () => {
          if (queue.broken) {
            throw new Error('Injected failure');
          }
        };
        return faulty;
      },
    });
    const end = await layOut();
    await chooseFromMenu('Marquer comme non lu');
    await settle();
    queue.broken = true;
    await pressRead();
    await settle();
    queue.broken = false;
    await scrollTo(at(0.6, end));
    await settle(6_000);
    await goBack();
    await settle();
    expect((await queued(app)).map(({ body }) => body)).toEqual([{ read_status: 'to_read' }]);
  });
});

describe("The button « J'ai lu »", () => {
  test('The round button opens at the end of the fiche', async () => {
    await openFiche([aFiche()], accepted);
    const end = await layOut();
    await layOutWords(128);
    const bar = within(screen.getByTestId('fiche-reading-bar'));
    const button = () => bar.getByRole('button', { name: LABEL });
    expect(shape(button())).toBe('round');
    expect(styleOf(button())).toMatchObject({ width: BAR, minHeight: BAR });
    // The ink waits where the round button is, behind nothing: it opens from the right.
    expect(styleOf(within(button()).getByTestId('finish-ink', hidden)).transform).toEqual([
      { translateX: 128 - BAR },
    ]);
    // Beside the reading bar, at its right.
    const [first, second] = bar.getAllByRole('button');
    expect(first!.props.accessibilityLabel).toMatch(/^Sommaire, 5 sections/);
    expect(second).toBe(button());

    await scrollTo(at(0.9, end));
    expect(shape(button())).toBe('round');
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(shape(button())).toBe('open');
    expect(styleOf(button()).width).toBe(128);
    const ink = styleOf(within(button()).getByTestId('finish-ink', hidden));
    expect(ink).toMatchObject({
      transform: [{ translateX: 0 }],
      backgroundColor: tokens.colors.light.action,
      transitionProperty: ['transform', 'opacity'],
    });
    expect(ink.transitionDuration).toBeLessThan(300);

    await scrollTo(end - 1_000);
    // The mascot goes under it first.
    await settle();
    expect(shape(button())).toBe('round');
    expect(styleOf(button()).width).toBe(BAR);
    expect(button().props.accessibilityLabel).toBe(LABEL);
  });

  test('In a fiche already read the button is round until its end', async () => {
    await openFiche([aFiche(FIVE, read)], accepted);
    const end = await layOut();
    // The ring says the reading that is recorded, not where the fiche is.
    expect(ficheProgress()).toBe(100);
    expect(shape()).toBe('round');
    await scrollTo(end);
    expect(shape()).toBe('open');
    await scrollTo(end - 1_000);
    expect(shape()).toBe('round');
  });

  test.each([
    ['to read', aFiche(ONE)],
    ['already read', aFiche(ONE, read)],
  ])('a fiche %s that holds in the screen has it open at once', async (_, item) => {
    await openFiche([item], accepted);
    expect(shape()).toBe('round');
    await layOutFiche({ templateTop: 200, templateBottom: 500, ...IPHONE });
    expect(shape()).toBe('open');
    // Longer, once another analysis has come: its end is further.
    await layOutFiche({ templateTop: 200, templateBottom: 2_000, ...IPHONE });
    expect(shape()).toBe('round');
  });

  test('its glass is within the ink that covers it', async () => {
    await openFiche([aFiche()], accepted);
    const end = await layOut();
    const glass = () =>
      styleOf(within(screen.getByRole('button', { name: LABEL })).getByTestId('glass', hidden));
    expect(glass()).toMatchObject({ right: 0, top: 0, width: BAR, height: BAR });
    await scrollTo(end);
    expect(glass()).toMatchObject({ right: 2, top: 2, width: BAR - 4, height: BAR - 4 });
    expect(glass().borderRadius).toBe(BAR / 2 - 2);
  });

  test("VoiceOver finds J'ai lu at the title of the fiche", async () => {
    const app = await renderApp({ content: { items: [aFiche(FIVE, inProgress)] }, ...unanswered });
    await openResumed();
    await layOut();
    const title = screen.getByRole('header', { name: TITLE });
    expect(actionsOf(title)).toEqual(['Reprendre à 40 %', 'Sommaire', LABEL, 'Modifier le titre']);
    await chooseAction(title, LABEL);
    await settle();
    expect(app.pathname()).toBe('/');
    expect(toastText()).toBe('Lu.');
  });

  test('with reduced motion it changes at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche()], accepted);
    await scrollTo(await layOut());
    expect(shape()).toBe('open');
    expect(styleOf(screen.getByTestId('finish-ink', hidden))).not.toHaveProperty(
      'transitionDuration',
    );
  });

  test("A fiche without a reading bar has J'ai lu alone", async () => {
    await openFiche([aFiche(ONE)], accepted);
    await layOut(ONE);
    expect(screen.queryByTestId('fiche-reading-bar')).toBeNull();
    const bar = screen.getByTestId('fiche-finish-bar');
    expect(within(bar).getAllByRole('button')).toHaveLength(1);
    expect(styleOf(within(bar).getByRole('button', { name: LABEL })).marginLeft).toBe('auto');

    const free = () =>
      Number(
        styleOf(inTop('library').getByTestId('fiche-scroll')).paddingBottom ??
          (
            inTop('library').getByTestId('fiche-scroll').props.contentContainerStyle as {
              paddingBottom?: number;
            }[]
          ).reduce((sum, style) => style.paddingBottom ?? sum, 0),
      );
    expect(free()).toBe(tokens.spacing.xxl + BAR);
    await layOutBar('fiche-finish-bar', 70);
    expect(free()).toBe(tokens.spacing.xxl + 70);
  });

  test("No J'ai lu in the review nor without a fiche", async () => {
    const item = aFiche();
    await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
    await press(itemCard()!);
    await settle();
    expect(screen.getByTestId('fiche-review-bar')).toBeVisible();
    expect(buttons()).toEqual([]);
    expect(screenText()).not.toContain('Et maintenant');
    await tearDown();

    await openFiche(
      [aFiche(FIVE, { fiche: undefined, status: 'extracted', analyzed_at: null })],
      accepted,
    );
    expect(screen.getByTestId('fiche-header')).toBeVisible();
    expect(buttons()).toEqual([]);
    expect(screenText()).not.toContain('Et maintenant');
  });
});
