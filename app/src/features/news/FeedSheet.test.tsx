// The sheet of a source (news-choices-screen): found from the address of a site, added, tied, or
// given another address.
import { screen } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { problem } from '@/testing/fakeNews';
import { writeAnswers, type WriteAnswer } from '@/testing/fakeWrites';
import { alertsShown, goBack, press, settle, tabSets, type App } from '@/testing/renderApp';

import type { FoundFeed, NewsChoices } from './choices';
import { aChoices, aFeed, aFound, aGeneralFeed, aTopic, failing } from './__fixtures__/builders';
import {
  announced,
  button,
  focused,
  groupUnder,
  isOn,
  openNews,
  page,
  pressSources,
  queryButton,
  row,
  switchOf,
  tickOf,
  typeIn,
} from './__fixtures__/page';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const ADDRESS = 'Adresse du site';
const sheet = () => screen.queryByTestId('news-feed-sheet');
const address = (): unknown => screen.getByLabelText(ADDRESS).props.value;

const two = () =>
  aChoices({
    topics: [aTopic(1, 'Infra et DevOps', [1]), aTopic(2, 'Vélo')],
    feeds: [aFeed(1, 'Zinc'), aFeed(2, 'Cuivre', { status: 'unused' }), aGeneralFeed(3, 'La Dune')],
  });

/** The sheet opened from `from`, « Ajouter une source » pressed there. */
async function openSheet(
  from: 'topic' | 'general' | 'sources',
  choices: NewsChoices = two(),
  found: FoundFeed | null = aFound(),
): Promise<App> {
  const app = await openNews(choices, {
    url: from === 'topic' ? '/news/topic/1' : from === 'general' ? '/news/general' : '/news',
    prepare: (news) => {
      news.found = found;
    },
  });
  if (from === 'sources') {
    await pressSources();
  }
  await press(row('Ajouter une source'));
  await settle();
  return app;
}

async function search(text: string): Promise<void> {
  await typeIn(ADDRESS, text);
  await press(button('Chercher'));
  await settle();
}

const LOOKUP = '/api/news/feeds/lookup';

describe('A source is added from the address of its site', () => {
  test('A source found is added', async () => {
    const app = await openSheet('topic');

    focused();

    await search(' korben.info ');

    // « Arrêter la recherche » is gone: VoiceOver goes to what was found.
    expect(focused()).toEqual(['Flux trouvé, Korben, En français, 7 par jour']);

    expect(app.news.sent()).toEqual([['POST', LOOKUP, { address: 'korben.info' }]]);
    for (const text of [
      'Flux trouvé',
      'Korben',
      'En français, 7 par jour',
      ...aFound().titles,
      "L'IA a le droit de lire ce site.",
    ]) {
      expect(screen.getByText(text)).toBeVisible();
    }
    expect(isOn(tickOf('Infra et DevOps'))).toBe(true);
    expect(isOn(tickOf('Vélo'))).toBe(false);

    await press(button('Ajouter'));
    await settle();

    expect(app.news.sent().at(-1)).toEqual([
      'POST',
      '/api/news/feeds',
      { url: 'https://korben.info/feed', section: 'tech', topic_ids: [1] },
    ]);
    expect(sheet()).toBeNull();
    expect(isOn(switchOf('Korben'))).toBe(true);
    // It may be out of view: said, then gone.
    expect(page().getByText('Korben ajoutée')).toBeVisible();
    expect(announced()).toContain('Korben ajoutée');
    await settle(4_000);
    expect(page().queryByText('Korben ajoutée')).toBeNull();
  });

  test('at least one topic is needed', async () => {
    const app = await openSheet('topic');
    await search('korben.info');

    await press(tickOf('Infra et DevOps'));
    expect(button('Ajouter')).toBeDisabled();
    await press(tickOf('Vélo'));
    await press(button('Ajouter'));
    await settle();

    expect(app.news.sent().at(-1)?.[2]).toMatchObject({ topic_ids: [2] });
  });

  test('a topic that is gone meanwhile is not sent, though it was ticked', async () => {
    const app = await openSheet('topic');
    app.news.choices = { ...two(), topics: [aTopic(2, 'Vélo')] };
    app.news.answer(problem(409, 'no-feed'));
    // What was refused has the choices read again.
    await search('korben.info');
    await press(button('Chercher'));
    await settle();
    app.news.answer(problem(400, 'unknown-topic', "Le thème choisi n'existe pas."));
    await press(button('Ajouter'));
    await settle();

    expect(screen.queryByRole('checkbox', { name: 'Infra et DevOps' })).toBeNull();
    expect(button('Ajouter')).toBeDisabled();
    await press(tickOf('Vélo'));
    await press(button('Ajouter'));
    await settle();

    expect(app.news.sent().at(-1)?.[2]).toMatchObject({ topic_ids: [2] });
    expect(sheet()).toBeNull();
  });

  test('topics ticked, then the general news chosen: none is sent', async () => {
    const app = await openSheet('sources');
    await search('korben.info');
    await press(tickOf('Vélo'));

    await press(screen.getByRole('tab', { name: 'Actualités' }));
    await press(button('Ajouter'));
    await settle();

    expect(app.news.sent().at(-1)?.[2]).toMatchObject({ section: 'general', topic_ids: [] });
  });

  test('without any topic, it says that the source goes to the general news', async () => {
    const app = await openSheet('sources', aChoices());
    await search('korben.info');

    expect(screen.getByText('Elle ira dans tes Actualités.')).toBeVisible();
    await press(button('Ajouter'));
    await settle();
    expect(app.news.sent().at(-1)?.[2]).toMatchObject({ section: 'general' });
  });

  test('the address cannot change while the source is being added', async () => {
    const app = await openSheet('topic');
    await search('korben.info');
    const held = app.news.hold();
    app.news.answer(held.answer);

    await press(button('Ajouter'));
    expect(screen.getByLabelText(ADDRESS).props.editable).toBe(false);
    expect(button('Chercher')).toBeDisabled();
    held.release(problem(409, 'news-limit'));
    await settle();

    expect(screen.getByLabelText(ADDRESS).props.editable).toBe(true);
  });

  test('An addition without answer may have been made', async () => {
    const app = await openSheet('topic');
    await search('korben.info');
    app.news.answer(writeAnswers.never());
    await press(button('Ajouter'));
    await settle(39_000);
    expect(alertsShown()).toEqual([]);
    // The server had added it: only its answer was lost.
    const korben = aFeed(9, 'Korben', { url: aFound().url });
    const [infra, velo] = two().topics;
    app.news.choices = {
      ...two(),
      topics: [{ ...infra!, feed_ids: [1, 9] }, velo!],
      feeds: [...two().feeds, korben],
    };
    await settle(1_000);

    expect(alertsShown()).toHaveLength(1);
    expect(alertsShown()[0]?.title).toBe('Pas de réponse du NAS');
    expect(alertsShown()[0]?.message).toMatch(/a peut-être été ajoutée/);
    await settle();
    expect(screen.getByText('Tu la suis déjà')).toBeVisible();
    expect(queryButton('Ajouter')).toBeNull();
  });

  test('once the NAS no longer answers, nothing can be looked for nor added', async () => {
    const app = await openSheet('topic');
    await search('korben.info');
    app.news.networkOff = true;
    await press(button('Ajouter'));
    await settle();

    expect(screen.getByText('Hors ligne')).toBeVisible();
    expect(button('Ajouter')).toBeDisabled();
    expect(button('Chercher')).toBeDisabled();
    const before = app.news.sent().length;
    app.news.networkOff = false;
    await press(button('Ajouter'));
    await press(button('Chercher'));
    expect(app.news.sent()).toHaveLength(before);
  });

  test('a source or a topic that is gone says so', async () => {
    await openNews(two(), { url: '/news-feed?address=99' });
    expect(screen.getByText("Cette source n'existe plus.")).toBeVisible();
    expect(queryButton('Chercher')).toBeNull();
    await tearDown();

    await openNews(two(), { url: '/news-feed?topic=99' });
    expect(screen.getByText("Ce thème n'existe plus.")).toBeVisible();
  });

  test('A site that refuses the AI cannot serve a topic', async () => {
    const refusing = aFound({ name: 'Le Refus', link_only: true });
    await openSheet('topic', two(), refusing);
    await search('refus.example.com');

    expect(screen.getByText(/ses articles ne pourraient pas être jugés/)).toBeVisible();
    expect(queryButton('Ajouter')).toBeNull();
    await tearDown();

    const app = await openSheet('general', two(), refusing);
    await search('refus.example.com');
    expect(screen.getByText('Titres et liens seulement')).toBeVisible();
    await press(button('Ajouter'));
    await settle();

    expect(app.news.sent().at(-1)?.[2]).toEqual({
      url: refusing.url,
      section: 'general',
      topic_ids: [],
    });
    expect(groupUnder('Titres et liens seulement')).toContain('Le Refus');
  });

  test('Each failure says what to do', async () => {
    const app = await openSheet('topic');
    const answers: [WriteAnswer, RegExp][] = [
      [problem(409, 'no-feed'), /l'adresse de son flux, colle-la ici/],
      [problem(409, 'site-unreachable'), /réessaie plus tard/],
      [problem(400, 'address-not-public'), /réseau local/],
      [problem(400, 'invalid-url'), /par exemple exemple\.fr/],
      [writeAnswers.noAnswer(), /Réessaie une fois connecté/],
    ];
    const said: string[] = [];

    for (const [answer, text] of answers) {
      app.news.answer(answer);
      await search('marmite.example.com');
      const shown = screen.getByText(text);
      expect(shown).toBeVisible();
      said.push(String(shown.children));
      expect(address()).toBe('marmite.example.com');
      expect(queryButton('Ajouter')).toBeNull();
    }
    expect(new Set(said).size).toBe(5);
  });

  test('A source already there is offered as it is', async () => {
    const app = await openSheet('topic', two(), aFound({ name: 'Cuivre', feed_id: 2 }));
    await search('cuivre.example.com');

    expect(screen.getByText('Tu la suis déjà')).toBeVisible();
    expect(queryButton('Ajouter')).toBeNull();
    await press(button('Utiliser pour « Infra et DevOps »'));
    await settle();

    expect(app.news.sent().at(-1)).toEqual(['PUT', '/api/news/topics/1/feeds/2', null]);
    expect(sheet()).toBeNull();
    expect(isOn(switchOf('Cuivre'))).toBe(true);
    expect(page().getByText('Cuivre ajoutée')).toBeVisible();
  });

  test('one of the general news serves no topic, and its page is offered', async () => {
    const app = await openSheet('topic', two(), aFound({ name: 'La Dune', feed_id: 3 }));
    await search('dune.example.com');

    expect(screen.getByText(/elle ne sert aucun thème/)).toBeVisible();
    expect(queryButton(/^Utiliser/)).toBeNull();
    await press(button('Voir cette source'));
    await settle();

    expect(app.pathname()).toBe('/news/feed/3');
    expect(tabSets()).toBe(1);
  });

  test('An address is not looked for twice', async () => {
    const app = await openSheet('topic');
    app.news.answer(writeAnswers.never());
    await typeIn(ADDRESS, 'lent.example.com');

    await press(button('Chercher'));
    await press(button('Chercher'));
    expect(screen.getByText(/jusqu'à 30 secondes/)).toBeVisible();
    await settle(20_000);
    const [request] = app.news.requests.filter(({ path }) => path === LOOKUP);
    expect(request?.aborted).toBe(false);
    await goBack();
    await settle();

    expect(app.news.sent()).toHaveLength(1);
    expect(request?.aborted).toBe(true);
    expect(alertsShown()).toEqual([]);
  });

  test('a search is stopped by its button, or given up after forty seconds', async () => {
    const app = await openSheet('topic');
    app.news.answer(writeAnswers.never(), writeAnswers.never());
    await typeIn(ADDRESS, 'lent.example.com');
    await press(button('Chercher'));

    focused();
    await press(button('Arrêter la recherche'));
    await settle();
    expect(focused()).toEqual(['Chercher']);
    expect(screen.queryByText(/jusqu'à 30 secondes/)).toBeNull();
    expect(screen.queryByText('Le NAS ne répond pas')).toBeNull();
    expect(button('Chercher')).toBeEnabled();

    await press(button('Chercher'));
    await settle(39_000);
    expect(screen.getByText(/jusqu'à 30 secondes/)).toBeVisible();
    await settle(1_000);
    // The time its answer takes to unfold.
    await settle();
    expect(screen.getByText('Le NAS ne répond pas')).toBeVisible();
    expect(app.news.requests.filter(({ path }) => path === LOOKUP).map((r) => r.aborted)).toEqual([
      true,
      true,
    ]);
  });

  test('another address drops what was found', async () => {
    await openSheet('topic');
    await search('korben.info');

    await typeIn(ADDRESS, 'korben.inf');

    expect(screen.queryByText('Flux trouvé')).toBeNull();
    expect(queryButton('Ajouter')).toBeNull();
  });

  test('opened from a topic, the other sources are offered too', async () => {
    const app = await openSheet('topic');
    expect(screen.queryByRole('checkbox', { name: /^(Zinc|La Dune)/ })).toBeNull();

    await press(tickOf('Cuivre'));
    await settle();

    expect(app.news.sent()).toEqual([['PUT', '/api/news/topics/1/feeds/2', null]]);
    // Still there, ticked: a second press undoes it.
    expect(isOn(tickOf('Cuivre'))).toBe(true);
  });

  test('opened from the sources, it asks where to put the one found', async () => {
    const app = await openSheet('sources');
    await search('korben.info');
    expect(button('Ajouter')).toBeDisabled();

    await press(screen.getByRole('tab', { name: 'Actualités' }));
    await press(button('Ajouter'));
    await settle();

    expect(app.news.sent().at(-1)?.[2]).toEqual({
      url: 'https://korben.info/feed',
      section: 'general',
      topic_ids: [],
    });
    expect(groupUnder('Actualités')).toContain('2 sources');
  });

  test('a site that refuses the AI goes to the general news only, wherever it is added', async () => {
    const app = await openSheet('sources', two(), aFound({ link_only: true }));
    await search('refus.example.com');

    expect(screen.queryByRole('tab', { name: 'Tes thèmes' })).toBeNull();
    await press(button('Ajouter'));
    await settle();
    expect(app.news.sent().at(-1)?.[2]).toMatchObject({ section: 'general' });
  });

  test('an addition refused is said, and keeps the address', async () => {
    const app = await openSheet('topic');
    await search('korben.info');
    app.news.answer(problem(409, 'news-limit', 'La veille lit 120 sources au plus.'));

    await press(button('Ajouter'));
    await settle();

    expect(alertsShown().at(-1)?.message).toBe('La veille lit 120 sources au plus.');
    expect(address()).toBe('korben.info');
    expect(button('Ajouter')).toBeEnabled();
  });
});

describe('a failing source is given another address', () => {
  async function openAddress(found: FoundFeed): Promise<App> {
    const app = await openNews(
      aChoices({
        topics: [aTopic(1, 'Java', [1])],
        feeds: [aFeed(1, 'Zinc', failing(3)), aFeed(2, 'Cuivre')],
      }),
      {
        url: '/news/feed/1',
        prepare: (news) => {
          news.found = found;
        },
      },
    );
    await press(row("Changer l'adresse"));
    await settle();
    return app;
  }
  const searchNew = async (text: string) => {
    await typeIn('Nouvelle adresse', text);
    await press(button('Chercher'));
    await settle();
  };

  test('what is there is seen before it is used', async () => {
    const app = await openAddress(aFound());
    await searchNew('korben.info');
    expect(screen.getByText('Un outil libre pour surveiller son NAS')).toBeVisible();

    await press(button('Utiliser cette adresse'));
    await settle();

    expect(app.news.sent().at(-1)).toEqual([
      'PATCH',
      '/api/news/feeds/1',
      { address: 'https://korben.info/feed' },
    ]);
    expect(sheet()).toBeNull();
    expect(page().queryByText(/Ne répond plus/)).toBeNull();
    expect(page().getByText('Adresse de Zinc changée')).toBeVisible();
  });

  test('neither the address of another source nor one that refuses the AI can be used', async () => {
    await openAddress(aFound({ feed_id: 2 }));
    await searchNew('cuivre.example.com');
    expect(screen.getByText('Tu la suis déjà')).toBeVisible();
    expect(queryButton('Utiliser cette adresse')).toBeNull();
    await tearDown();

    await openAddress(aFound({ link_only: true }));
    await searchNew('refus.example.com');
    expect(screen.getByText(/ses articles ne pourraient pas être jugés/)).toBeVisible();
    expect(queryButton('Utiliser cette adresse')).toBeNull();
  });

  test('a site slow to answer for the new address is waited for', async () => {
    const app = await openAddress(aFound());
    await searchNew('korben.info');
    app.news.answer(writeAnswers.never());

    await press(button('Utiliser cette adresse'));
    await settle(39_000);
    expect(app.news.requests.at(-1)).toMatchObject({ method: 'PATCH', aborted: false });
    expect(alertsShown()).toEqual([]);
    await settle(1_000);
    expect(alertsShown()).toHaveLength(1);
  });

  test('the same source found at another address can be used', async () => {
    await openAddress(aFound({ feed_id: 1 }));
    await searchNew('zinc.example.com');

    expect(button('Utiliser cette adresse')).toBeEnabled();
  });
});
