// The last card of an edition, its end (story-screen, edition-screen, news-cards design D4, D6, D8): what
// it says and offers, what it changes, and the bar that goes down. On the app's real routes, a real copy
// and a real queue; every title is fictitious.
import { AccessibilityInfo } from 'react-native';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { blend } from '@/testing/blend';
import { dragCards, turnTo, turnWith } from '@/testing/cards';
import {
  endTransition,
  followLink,
  goBack,
  press,
  scrollCommands,
  setHeaderHeight,
  settle,
  styleOf,
  topMenu,
  type App,
} from '@/testing/renderApp';
import { EDITION_SEA, ON_WATER, WATER } from '@/ui/art/water';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  DAY,
  focused,
  hasDot,
  marksSent,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  today,
  top,
} from './__fixtures__/edition';
import { control, pressTwice } from './__fixtures__/keep';
import { placeShown, queued, readOf, shownTitle, silent } from './__fixtures__/story';

const YESTERDAY = '2026-12-15';
const READ_AT = '2026-12-16T05:50:00Z';
const END = "C'est tout pour ce matin";
const DONE = "J'ai terminé";
const BACK = 'Revenir à la liste';
const hidden = { includeHiddenElements: true };

const shown = () => [shownTitle(), placeShown()];
/** The button of the last card, by its name; null without it. */
const button = (name: string) => top().queryByRole('button', { name });
const line = () => today().getByRole('button', { name: 'Édition du matin lue' });
/** The editions read here that the server was told of. */
const finishes = (app: App) => marksSent(app).filter(([method]) => method === 'PUT');

beforeEach(async () => {
  // That of jest is an accessibility one.
  await setFontScale(1);
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

describe('The last card is the end of the edition', () => {
  test('Reaching the last card marks nothing', async () => {
    const app = await showEdition({ general: stories(3) }, { writes: silent });
    await press(story('Actualité 3'));

    await turnTo(4);
    expect(shown()).toEqual([END, 'Fin']);
    expect(top().getByText('Prochaine édition vers 6\u00a0h\u00a015.')).toBeVisible();
    expect(button(DONE)).toBeVisible();
    expect(button(BACK)).toBeNull();
    // The route keeps the event it comes after.
    expect(app.pathname()).toBe(`/editions/${DAY}/3`);
    await goBack();
    await settle();

    expect(storyTitles().map(hasDot)).toEqual([true, true, false]);
    expect(await queued(app)).toEqual(readOf(3));
    expect(finishes(app)).toEqual([]);
  });

  test('The edition is finished from its last card', async () => {
    const app = await showEdition({ general: stories(3) }, { writes: silent });
    await setHeaderHeight(168);
    await press(story('Actualité 3'));
    await turnTo(4);
    scrollCommands();
    focused();

    await press(button(DONE)!);
    await settle();
    // Not under the cards that still close.
    expect(focused()).toEqual([]);
    await endTransition();
    expect(focused()).toEqual(['Édition du matin lue']);

    expect(app.pathname()).toBe('/');
    expect(line()).toBeVisible();
    expect(storyTitles()).toEqual([]);
    expect(scrollCommands()).toEqual([{ y: -168, animated: false }]);
    expect(await app.editionReads.pending()).toEqual([DAY]);
    await press(line());
    expect(storyTitles().map(hasDot)).toEqual([false, false, false]);
  });

  test('An edition that could not be kept as read is still to read', async () => {
    const queue = { broken: false };
    await showEdition(
      { general: stories(2) },
      {
        openQueue: async (inner) => {
          const { db, faults } = faultyDb(inner);
          faults.beforeWrite = () => {
            if (queue.broken) {
              throw new Error('Injected failure');
            }
          };
          return db;
        },
      },
    );
    await press(story('Actualité 2'));
    await turnTo(3);
    queue.broken = true;

    await press(button(DONE)!);
    await settle();

    await endTransition();
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2']);
    expect(focused()).not.toContain('Édition du matin lue');
    expect(today().getByRole('button', { name: DONE })).toBeVisible();
  });

  test('A previous morning ends without « J’ai terminé »', async () => {
    const app = await showEdition([
      anEdition(DAY, { general: stories(1) }),
      anEdition(YESTERDAY, { general: stories(2, 'Hier') }),
    ]);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    await press(top().getByRole('button', { name: /^Hier 2,/ }));

    await turnTo(3);
    expect(shown()).toEqual(["Fin de l'édition", 'Fin']);
    expect(top().queryByText(/^Prochaine édition/)).toBeNull();
    expect(button(DONE)).toBeNull();
    await press(button(BACK)!);

    expect(app.pathname()).toBe(`/editions/${YESTERDAY}`);
    expect(top().getByRole('button', { name: /^Hier 2,/ })).toBeVisible();
    expect(finishes(app)).toEqual([]);
  });

  test('An edition already read ends without « J’ai terminé »', async () => {
    await showEdition({ general: stories(2), read_at: READ_AT });
    await press(line());
    await press(story('Actualité 2'));

    await turnTo(3);

    expect(shown()).toEqual([END, 'Fin']);
    expect(button(BACK)).toBeVisible();
    expect(button(DONE)).toBeNull();
  });

  test('the edition of yesterday is finished there while Aujourd’hui shows it', async () => {
    const app = await showEdition([anEdition(YESTERDAY, { general: stories(1, 'Hier') })]);
    await press(story('Hier 1'));

    await turnTo(2);
    expect(shown()).toEqual(["Fin de l'édition", 'Fin']);
    await press(button(DONE)!);
    await settle();

    expect(finishes(app)).toEqual([['PUT', `/api/editions/${YESTERDAY}/read`]]);
    expect(today().getByRole('button', { name: "Édition d'hier lue" })).toBeVisible();
  });

  test.each([
    ["Aujourd'hui", BACK, '/'],
    ['a previous morning', BACK, `/editions/${YESTERDAY}`],
    ['a previous morning that Aujourd’hui shows', DONE, `/editions/${YESTERDAY}`],
  ])('its button, touched twice, closes one screen: %s', async (from, name, path) => {
    const read_at = from === "Aujourd'hui" ? READ_AT : null;
    const app = await showEdition([
      ...(name === DONE ? [] : [anEdition(DAY, { general: stories(1), read_at })]),
      anEdition(YESTERDAY, { general: stories(1, 'Hier') }),
    ]);
    if (from === "Aujourd'hui") {
      await press(line());
      await press(story('Actualité 1'));
    } else {
      await followLink('/editions');
      await followLink(`/editions/${YESTERDAY}`);
      await press(top().getByRole('button', { name: /^Hier 1,/ }));
    }
    await turnTo(2);

    await pressTwice(button(name)!);

    expect(app.pathname()).toBe(path);
  });

  test('what is written on its water is readable, and its button tall enough', async () => {
    await showEdition({ general: stories(1) });
    await press(story('Actualité 1'));
    await turnTo(2);

    const water = top().getByTestId('end-card-near-water', hidden);
    expect(styleOf(water)).toMatchObject({
      tintColor: EDITION_SEA.light.sea.near,
      opacity: WATER,
    });
    for (const { sea } of Object.values(EDITION_SEA)) {
      // The wave behind shows a little through it.
      const under = blend(sea.near, sea.middle, WATER);
      expect(contrast(ON_WATER, under)).toBeGreaterThanOrEqual(4.5);
    }
    for (const text of [END, /^Prochaine édition/]) {
      expect(styleOf(top().getByText(text)).color).toBe(ON_WATER);
    }
    expect(Number(styleOf(button(DONE)!).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
  });
});

describe('The last event leads to the last card', () => {
  test('The only event of an edition leads to its end', async () => {
    await showEdition({ general: stories(1) });

    await press(story('Actualité 1'));
    expect(shown()).toEqual(['Actualité 1', '1 sur 1']);
    expect(topMenu('today')).toEqual(['Fin']);
    await turnTo(2);
    expect(shown()).toEqual([END, 'Fin']);
    await turnTo(1);

    expect(shown()).toEqual(['Actualité 1', '1 sur 1']);
  });

  test('The bar goes down on the last card', async () => {
    await showEdition({ general: stories(2) });
    await press(story('Actualité 2'));
    await settle();
    const placeOf = (testID: string) =>
      JSON.stringify(styleOf(top().getByTestId(testID, hidden)).transform);
    const up = [placeOf('action-bar-way'), placeOf('page-fade')];
    expect(control('Garder le lien')).toBeVisible();

    // As soon as it is in front.
    await dragCards(2.6);
    expect(top().queryAllByRole('button', { name: /^(Garder|Suivre|Non lue)/ })).toEqual([]);
    expect(top().getByTestId('action-bar-way', hidden).props.pointerEvents).toBe('none');
    await turnTo(3);
    await settle();
    expect(placeOf('action-bar-way')).not.toBe(up[0]);
    expect(placeOf('page-fade')).not.toBe(up[1]);

    await turnTo(2);
    await settle();
    expect(control('Garder le lien')).toBeVisible();
    expect([placeOf('action-bar-way'), placeOf('page-fade')]).toEqual(up);
  });

  test('The last event dismissed gives way to the end', async () => {
    const app = await showEdition({ general: stories(2) });
    await press(story('Actualité 2'));
    await settle();
    focused();

    await turnWith(() => press(control('Pas pour moi')));

    expect(shown()).toEqual([END, 'Fin']);
    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    await settle();
    expect(focused()).toEqual([END]);
    expect(finishes(app)).toEqual([]);
    // Its card is still there.
    await turnTo(2);
    expect(top().getByTestId('story-overline')).toHaveTextContent('Écartée');
  });
});
