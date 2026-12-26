// Keeping a news item from the screen of its event (story-screen, news-keep design D5, D6, news-cards
// design D7): the gesture in its bar, the medium its card names before, what it says after. On the app's
// real routes, a real copy and a real queue.
import { within } from 'expo-router/testing-library';

import {
  aCategory,
  anEdition,
  anItem,
  genericFiche,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  actionSheetsShown,
  alertsShown,
  chooseInActionSheet,
  goBack,
  press,
  settle,
  styleOf,
} from '@/testing/renderApp';
import { turnTo, wholeCards } from '@/testing/cards';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import tokens from '@/ui/theme/tokens.json';

import {
  aStory,
  focused,
  setFontScale,
  showEdition,
  stories,
  story,
  toastText,
  today,
  top,
} from './__fixtures__/edition';
import {
  accepts,
  aKeptItem,
  arvenel,
  captured,
  control,
  HERE,
  KEPT,
  NewsServer,
  NIGHT,
  OCTET,
  offers,
  pressTwice,
  refuses,
  says,
  showNews,
  sync,
} from './__fixtures__/keep';
import { barWords } from './__fixtures__/story';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

/** Presses « Garder », then lets what follows end: the sending, the sync, its item. */
async function keep(name = 'Garder'): Promise<void> {
  await press(control(name));
  await settle();
  await settle();
}

describe('A news item is kept from the screen of its event', () => {
  test('A news item is kept in one gesture', async () => {
    const app = await showNews(new NewsServer(), [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    expect(says('Média à garder')).toBe(true);
    expect(says('Octet, avec sa fiche la nuit prochaine.')).toBe(true);

    await keep();

    expect(captured(app).map(({ body }) => body)).toEqual([
      { url: OCTET, is_private: false, client_id: expect.any(String), source: 'rss' },
    ]);
    expect(says(KEPT)).toBe(true);
    expect(says(NIGHT)).toBe(true);
    expect(offers('Garder')).toBe(false);
  });

  test('A news item is kept without network', async () => {
    const server = new NewsServer({ down: true });
    const news = [arvenel([accepts('Octet')])];
    const first = await showNews(server, news);
    await press(story('Arvenel'));

    await keep();
    expect([says(KEPT), says(HERE)]).toEqual([true, true]);

    const app = await showNews(server, news, { content: undefined, relaunch: first });
    expect(says(KEPT)).toBe(true);
    await press(story('Arvenel'));
    expect(says(HERE)).toBe(true);
    await server.up(app);

    expect(captured(app)).toHaveLength(1);
    expect(says(NIGHT)).toBe(true);
  });

  test('kept when the network has just gone, before any sync told it, it says it is not sent', async () => {
    const server = new NewsServer();
    const app = await showNews(server, [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    server.leave(app);

    await keep();

    const notSent = 'Sur cet iPhone, pas encore envoyée.';
    expect([says(KEPT), says(notSent)]).toEqual([true, true]);
  });

  test('A news item of a previous morning is kept', async () => {
    await showEdition(
      [
        anEdition('2026-12-16'),
        anEdition('2026-12-15', { general: [arvenel([accepts('Octet')])] }),
      ],
      new NewsServer().options(),
    );
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    await press(top().getByRole('button', { name: /^Arvenel, / }));

    await keep();

    expect(says(KEPT)).toBe(true);
  });

  test('pressed twice, it captures once', async () => {
    const app = await showNews(new NewsServer(), [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));

    await pressTwice(control('Garder'));

    expect(captured(app)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
  });

  test('a capture that cannot be kept says so, and can be tried again', async () => {
    let full = false;
    const app = await showNews(new NewsServer(), [arvenel([accepts('Octet')])], {
      openQueue: async (queue) => {
        const { db, faults } = faultyDb(queue);
        faults.beforeWrite = () => {
          if (full) {
            throw new Error('Injected failure');
          }
        };
        return db;
      },
    });
    await press(story('Arvenel'));

    full = true;
    await keep();
    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(says(KEPT)).toBe(false);

    full = false;
    await keep();
    expect(captured(app)).toHaveLength(1);
    expect(says(KEPT)).toBe(true);
  });

  test('refused, it is offered again, and « À envoyer » says why', async () => {
    const server = new NewsServer();
    const app = await showNews(server, [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    // Once the mark « read » of the event opened is sent.
    await settle();
    app.writes.answer({
      kind: 'problem',
      status: 400,
      type: 'about:blank',
      detail: 'Lien refusé.',
    });

    await keep();

    expect(offers('Garder')).toBe(true);
    await goBack();
    expect(today().getByText('À envoyer · 1')).toBeVisible();
    expect(today().getByText('Refusée : Lien refusé.')).toBeVisible();
    await press(story('Arvenel'));
    await keep();
    expect(captured(app)).toHaveLength(2);
    expect(says(KEPT)).toBe(true);
  });
});

describe('The article kept is named before the gesture', () => {
  const three = () =>
    arvenel([refuses('Le Cap'), accepts('Octet'), accepts('La Dune')], [2, 3], [3]);

  test('The most cited article is proposed', async () => {
    await showNews(new NewsServer(), [three()]);

    await press(story('Arvenel'));

    expect(says('La Dune, avec sa fiche la nuit prochaine.')).toBe(true);
  });

  test('Another medium is chosen', async () => {
    const app = await showNews(new NewsServer(), [three()]);
    await press(story('Arvenel'));

    await press(control('Autre média'));
    const sheet = actionSheetsShown().at(-1);
    expect(sheet?.title).toBe('Quel article garder ?');
    expect(sheet?.options.map((option) => option.replaceAll(/\s/g, ' '))).toEqual([
      'Le Cap : sans fiche',
      'Octet',
      'La Dune',
      'Annuler',
    ]);
    await chooseInActionSheet('Octet');
    expect(says('Octet, avec sa fiche la nuit prochaine.')).toBe(true);
    await keep();

    expect(captured(app).map(({ body }) => body)).toEqual([
      expect.objectContaining({ url: OCTET }),
    ]);
    expect(says(NIGHT)).toBe(true);
  });

  test('A medium chosen stays chosen', async () => {
    const others = ['Corval', 'Valbrune', 'Lorme', 'Brumal'].map((title) => aStory(title));
    const app = await showNews(new NewsServer(), [three(), ...others]);
    await press(story('Arvenel'));
    await press(control('Autre média'));
    await chooseInActionSheet('Octet');

    // Its card is no longer drawn.
    await turnTo(4);
    expect(wholeCards()).toEqual([3, 4, 5]);
    await turnTo(1);
    expect(says('Octet, avec sa fiche la nuit prochaine.')).toBe(true);
    await keep();

    expect(captured(app).map(({ body }) => body)).toEqual([
      expect.objectContaining({ url: OCTET }),
    ]);
  });

  test('the list closed, the article proposed stays', async () => {
    await showNews(new NewsServer(), [three()]);
    await press(story('Arvenel'));

    await press(control('Autre média'));
    await chooseInActionSheet('Annuler');

    expect(says('La Dune, avec sa fiche la nuit prochaine.')).toBe(true);
  });

  test('One article offers no other medium', async () => {
    await showNews(new NewsServer(), [arvenel([accepts('Octet')])]);

    await press(story('Arvenel'));

    expect([offers('Garder'), offers('Autre média')]).toEqual([true, false]);
  });
});

describe('A medium that refuses the AI is kept as a link, said before', () => {
  test('An event told only by media that refuse the AI', async () => {
    const app = await showNews(new NewsServer(), [
      { ...arvenel([refuses('Le Cap'), refuses('La Vigie')]), sentences: [] },
    ]);
    await press(story('Arvenel'));
    expect(says("Le Cap, sans fiche : son site refuse l'IA.")).toBe(true);
    // Its word is the one of any event; VoiceOver reads what it does.
    expect([barWords()[0], offers('Garder')]).toEqual(['Garder', false]);

    await keep('Garder le lien');

    expect(captured(app).map(({ body }) => body)).toEqual([
      expect.objectContaining({ url: 'https://lecap.example.com/a' }),
    ]);
    expect([says(KEPT), says('Le Cap, sans fiche')]).toEqual([true, true]);
    expect(toastText()).toBe('Gardée\u00a0: Le Cap, sans fiche.');
  });
});

describe('An event says that it is in the library', () => {
  test('A kept news item is told on the other iPhone', async () => {
    const server = new NewsServer();
    const app = await showNews(server, [arvenel([accepts('Octet')]), aStory('Corval')]);
    expect(says(KEPT)).toBe(false);

    const item = aKeptItem({
      status: 'analyzed',
      content_ok: true,
      fiche: genericFiche('Le budget est voté.'),
    });
    server.items = [item];
    await sync(app);

    expect(says(KEPT)).toBe(true);
    expect(story('Arvenel').props.accessibilityLabel).toBe('Arvenel, Octet, gardée, non lue');
    expect(story('Corval').props.accessibilityLabel).toBe('Corval, Octet, non lue');
    await press(story('Arvenel'));
    expect(says('Sa fiche est prête.')).toBe(true);
    await press(control('Ouvrir'));
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(says('Le budget est voté.')).toBe(true);
  });

  test('A page captured before is already there', async () => {
    const item = anItem({ url: `${OCTET}?utm_source=x`, source: 'share' });
    await showNews(new NewsServer({ items: [item] }), [arvenel([accepts('Octet')])]);
    expect(story('Arvenel').props.accessibilityLabel).toBe(
      'Arvenel, Octet, déjà dans ta bibliothèque, non lue',
    );

    await press(story('Arvenel'));

    expect(says('Déjà dans ta bibliothèque')).toBe(true);
    expect(offers('Ouvrir')).toBe(true);
  });

  test('A deleted item can be kept again', async () => {
    const item = aKeptItem();
    const app = await showNews(new NewsServer({ items: [item] }), [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    expect(offers('Garder')).toBe(false);

    await app.syncs({ deletedItems: [item.id] });

    expect(offers('Garder')).toBe(true);
    expect(says(KEPT)).toBe(false);
  });

  test('an event of a server older than the app still tells what the library holds', async () => {
    const { link_only: _, ...untold } = accepts('Octet');
    await showNews(new NewsServer({ items: [aKeptItem()] }), [
      arvenel([untold as ReturnType<typeof accepts>]),
    ]);

    await press(story('Arvenel'));

    expect([says(KEPT), offers('Ouvrir'), offers('Garder')]).toEqual([true, true, false]);
  });
});

describe('The screen says that the event is in the library', () => {
  test('A kept news item is told on the other iPhone', async () => {
    const server = new NewsServer();
    const app = await showNews(server, [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    expect(offers('Garder')).toBe(true);

    const item = aKeptItem({
      status: 'analyzed',
      content_ok: true,
      fiche: genericFiche('Le budget est voté.'),
    });
    server.items = [item];
    await sync(app);

    expect([says(KEPT), says('Sa fiche est prête.'), offers('Ouvrir')]).toEqual([true, true, true]);
    await press(control('Ouvrir'));
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });

  test('A page captured before is already there', async () => {
    const item = anItem({ url: `${OCTET}?utm_source=x`, source: 'share' });
    const app = await showNews(new NewsServer({ items: [item] }), [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    await settle();
    expect([says('Déjà dans ta bibliothèque'), offers('Ouvrir')]).toEqual([true, true]);
    const { color } = styleOf(within(control('Garder')).getByText('Garder'));
    expect(color).toBe(tokens.colors.light.textMuted);

    await keep();

    expect(toastText()).toBe('Déjà dans ta bibliothèque.');
    expect(captured(app)).toEqual([]);
    expect(await app.captures.all()).toEqual([]);
  });

  test('A deleted item can be kept again', async () => {
    const item = aKeptItem();
    const app = await showNews(new NewsServer({ items: [item] }), [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    expect(says(KEPT)).toBe(true);

    await app.syncs({ deletedItems: [item.id] });

    expect(offers('Garder')).toBe(true);
  });
});

describe('Keeping is usable with VoiceOver and at any text size', () => {
  test('The focus follows the gesture', async () => {
    const server = new NewsServer({ down: true });
    await showNews(server, [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    await settle();
    const label = () => String(story('Arvenel').props.accessibilityLabel);
    const button = control('Garder');
    focused();

    await keep();
    // VoiceOver is not moved: what it is on reads what it has become.
    expect(control('Gardée')).toBe(button);
    expect(focused()).toEqual([]);
    await goBack();
    // Read since its screen was opened.
    expect(label()).toBe('Arvenel, Octet, gardée');
    await press(story('Arvenel'));
    await settle();
    const done = control('Gardée');
    focused();

    await keep('Gardée');
    expect(control('Garder')).toBe(done);
    expect(focused()).toEqual([]);
    await goBack();
    expect(label()).toBe('Arvenel, Octet');
  });

  test('what a sync brings or removes takes no focus', async () => {
    const server = new NewsServer();
    const app = await showNews(server, [arvenel([accepts('Octet')])]);
    await press(story('Arvenel'));
    await settle();
    focused();

    server.items = [aKeptItem()];
    await sync(app);
    expect(says(NIGHT)).toBe(true);
    const ids = server.items.map(({ id }) => id);
    server.items = [];
    await app.syncs({ deletedItems: ids });

    expect(offers('Garder')).toBe(true);
    expect(focused()).toEqual([]);
  });

  test.each([
    ['a standard text size', 1, 'row'],
    ['an accessibility text size', 2, 'column'],
  ])('Every control to keep is tall enough, at %s', async (_name, fontScale, direction) => {
    const kept = { ...arvenel([accepts('Octet')]), title: 'Corval' };
    await showNews(
      new NewsServer({ items: [aKeptItem()] }),
      [arvenel([accepts('La Dune'), refuses('Le Cap')]), kept],
      { content: { items: [aKeptItem()], categories: [aCategory(1, 'Dev')] } },
    );
    await setFontScale(fontScale);
    const tallEnough = (names: string[]) => {
      for (const name of names) {
        expect(Number(styleOf(control(name)).minHeight)).toBeGreaterThanOrEqual(
          tokens.sizes.target,
        );
      }
      expect(styleOf(top().getByTestId('keep-row')).flexDirection).toBe(direction);
    };

    await press(story('Arvenel'));
    tallEnough(['Garder', 'Autre média']);
    expect(control('Garder').props.accessibilityLabel).toBe('Garder, Arvenel');
    await goBack();
    await press(story('Corval'));
    tallEnough(['Ouvrir', 'Gardée']);
    expect(control('Ouvrir').props.accessibilityLabel).toBe('Ouvrir, Corval');
  });

  test('a news item kept adds no « À envoyer » above the edition', async () => {
    await showNews(new NewsServer({ down: true }), [arvenel([accepts('Octet')]), ...stories(1)]);
    await press(story('Arvenel'));

    await keep();
    await goBack();

    expect(today().queryByText(/^À envoyer/)).toBeNull();
  });
});
