import { act, screen, within } from 'expo-router/testing-library';

import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import type { CacheDb, SqlParams } from '@/features/offline/db/CacheDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseAction,
  press,
  pressAlertButton,
  renderApp,
  settle,
  shownTab,
  typeSearch,
} from '@/testing/renderApp';

import { items, row, sent, showShelves, tagRow } from './__fixtures__/shelves';

afterEach(tearDown);

const targets = () => within(screen.getByTestId('merge-targets'));
/** The names of the targets offered, in order. */
const offered = () =>
  targets()
    .queryAllByRole('button')
    .map((target) =>
      String(target.props.accessibilityLabel).replace(/(, dans .+)?, \d+ éléments?$/, ''),
    );
const target = (name: string) =>
  targets().getByRole('button', { name: new RegExp(`^${name}(, dans .+)?, \\d+ éléments?$`) });
const lastAlert = () => alertsShown().at(-1);

describe('A merge offers its valid targets, then asks for confirmation', () => {
  test('The category targets leave out what is impossible', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(1, 'Dev'),
          aCategory(4, 'Java & Spring', { parent_id: 1 }),
          aCategory(3, 'Infra & DevOps'),
          aCategory(7, 'Kubernetes', { parent_id: 3 }),
        ],
      },
    });

    await chooseAction(row('Infra & DevOps'), 'Fusionner dans…');

    expect(offered()).toEqual(['Dev', 'Java & Spring']);
  });

  test('The category targets leave out every level below', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Java & Spring', { parent_id: 1 }),
          aCategory(4, 'Spring Boot', { parent_id: 2 }),
        ],
      },
    });

    await chooseAction(row('Dev'), 'Fusionner dans…');

    expect(offered()).toEqual(['Tech']);
  });

  test('The confirmation names a target subcategory by its whole path', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(5, 'Maison'),
          aCategory(6, 'Outils', { parent_id: 5 }),
          aCategory(1, 'Dev'),
          aCategory(2, 'Outils', { parent_id: 1 }),
          aCategory(7, 'Bricolage'),
        ],
      },
    });

    await chooseAction(row('Bricolage'), 'Fusionner dans…');
    await press(targets().getByRole('button', { name: 'Outils, dans Maison, 0 élément' }));

    expect(lastAlert()?.title).toBe('Fusionner « Bricolage » dans « Maison › Outils » ?');
  });

  test('The merge targets tell apart two categories of the same name', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Outils', { parent_id: 1 }),
          aCategory(5, 'Maison'),
          aCategory(6, 'Outils', { parent_id: 5 }),
          aCategory(7, 'Bricolage'),
        ],
      },
    });

    await chooseAction(row('Bricolage'), 'Fusionner dans…');

    expect(
      targets()
        .getAllByRole('button')
        .map((choice) => choice.props.accessibilityLabel),
    ).toEqual([
      'Maison, 0 élément',
      'Outils, dans Maison, 0 élément',
      'Tech, 0 élément',
      'Dev, dans Tech, 0 élément',
      'Outils, dans Tech › Dev, 0 élément',
    ]);
    expect(targets().getAllByText('Outils')).toHaveLength(2);
  });

  test("A category without subcategory can go into another's subcategory", async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(1, 'Dev'),
          aCategory(4, 'Java & Spring', { parent_id: 1 }),
          aCategory(8, 'Spring'),
        ],
      },
    });

    await chooseAction(row('Spring'), 'Fusionner dans…');

    expect(offered()).toEqual(['Dev', 'Java & Spring']);
  });

  test('A cancelled merge sends nothing', async () => {
    const app = await showShelves({
      content: {
        categories: [
          aCategory(3, 'Infra & DevOps'),
          aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' }),
        ],
        items: items(3, { category_id: 7 }),
      },
    });

    await chooseAction(row('Kubernetes'), 'Fusionner dans…');
    expect(
      screen.getByText(
        'Ses 3 éléments y passent. La cible garde son nom, sa couleur et sa description.',
      ),
    ).toBeVisible();
    await press(target('Infra & DevOps'));
    expect(lastAlert()).toMatchObject({
      title: 'Fusionner « Kubernetes » dans « Infra & DevOps » ?',
      message: "Ses 3 éléments y passent et « Kubernetes » disparaît. Une fusion ne s'annule pas.",
    });
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toHaveLength(0);
    expect(app.pathname()).toBe('/merge/category/7');
  });

  test('A confirmed category merge sends its target, then syncs', async () => {
    const app = await showShelves({
      content: { categories: [aCategory(7, 'Kubernetes'), aCategory(3, 'Infra & DevOps')] },
    });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Kubernetes'), 'Fusionner dans…');
    await press(target('Infra & DevOps'));
    await pressAlertButton('Fusionner');
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.ok(aCategory(3, 'Infra & DevOps')));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories/7/merge', { target_id: 3 }]]);
    expect(app.pathname()).toBe('/library');
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test('The confirmation of a root with subcategories says where they go', async () => {
    await showShelves({
      content: {
        categories: [
          aCategory(10, 'Conteneurs'),
          aCategory(11, 'Helm', { parent_id: 10 }),
          aCategory(3, 'Infra & DevOps'),
        ],
      },
    });

    await chooseAction(row('Conteneurs'), 'Fusionner dans…');
    await press(target('Infra & DevOps'));

    expect(lastAlert()?.message).toContain(
      'Ses sous-catégories passent sous Infra & DevOps ; celles de même nom y sont réunies.',
    );
  });

  test('A type merge says the fiches keep their format', async () => {
    const app = await showShelves({
      content: {
        contentTypes: [
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
          aContentType('tutorial', 'Tuto'),
        ],
        items: items(4, { content_type: 'video_guide' }),
      },
    });
    app.writes.answer(writeAnswers.ok(aContentType('tutorial', 'Tuto')));

    await chooseAction(row('Guide vidéo'), 'Fusionner dans…');
    await press(target('Tuto'));
    expect(lastAlert()).toMatchObject({
      title: 'Fusionner le type « Guide vidéo » dans « Tuto » ?',
      message:
        "Ses 4 éléments y passent. Leurs fiches gardent leur format jusqu'à une réanalyse. Une fusion ne s'annule pas.",
    });
    await pressAlertButton('Fusionner');
    await settle();

    expect(sent(app)).toEqual([
      ['POST', '/api/content-types/video_guide/merge', { target_key: 'tutorial' }],
    ]);
  });

  test('A tag target is searched by name and confirmed', async () => {
    const app = await showShelves({
      content: {
        tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes'), aTag(2, 'nas')],
        items: [...items(5, { tag_ids: [5] }), anItem({ tag_ids: [5, 3, 2] })],
      },
    });
    app.writes.answer(writeAnswers.ok(aTag(3, 'kubernetes', 6)));

    await chooseAction(tagRow('k8s'), 'Fusionner dans…');
    expect(offered()).toEqual(['kubernetes', 'nas']);
    await typeSearch('vin', 'sheet');
    await settle(50);
    expect(screen.queryByTestId('merge-targets')).toBeNull();
    expect(screen.getByText('Aucun tag')).toBeVisible();
    await typeSearch('kube', 'sheet');
    await settle(50);
    expect(offered()).toEqual(['kubernetes']);
    expect(screen.queryByText('Aucun tag')).toBeNull();
    await press(target('kubernetes'));
    expect(lastAlert()).toMatchObject({
      title: 'Fusionner le tag « k8s » dans « kubernetes » ?',
      message: "Ses 6 éléments portent désormais « kubernetes ». Une fusion ne s'annule pas.",
    });
    await pressAlertButton('Fusionner');
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/tags/5/merge', { target_id: 3 }]]);
  });
});

describe('An empty type is deleted after a confirmation', () => {
  test('A created type is merged from the shelves', async () => {
    const app = await showShelves({
      content: {
        contentTypes: [
          aContentType('podcast', 'Podcast', { has_template: false }),
          aContentType('tutorial', 'Tuto'),
        ],
        items: items(2, { content_type: 'podcast' }),
      },
    });
    app.writes.answer(writeAnswers.ok(aContentType('tutorial', 'Tuto')));

    await chooseAction(row('Podcast'), 'Fusionner dans…');
    expect(offered()).toEqual(['Tuto']);
    await press(target('Tuto'));
    await pressAlertButton('Fusionner');
    await settle();

    expect(sent(app)).toEqual([
      ['POST', '/api/content-types/podcast/merge', { target_key: 'tutorial' }],
    ]);
    expect(app.pathname()).toBe('/library');
  });
});

describe('A refused gesture says why', () => {
  test('A type given its own template meanwhile is not merged', async () => {
    const detail = 'Un type qui a son propre format ne se fusionne pas et ne se supprime pas.';
    const app = await showShelves({
      content: {
        contentTypes: [
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
          aContentType('tutorial', 'Tuto'),
        ],
      },
    });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:type-has-template', detail));

    await chooseAction(row('Guide vidéo'), 'Fusionner dans…');
    await press(target('Tuto'));
    await pressAlertButton('Fusionner');
    await settle();

    expect(lastAlert()).toMatchObject({ title: 'Hippo a refusé', message: detail });
  });
});

describe('A merge whose answer is lost can be sent again as is', () => {
  test('A merge sent again after a lost answer succeeds', async () => {
    const app = await showShelves({
      content: {
        tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes')],
        items: [anItem({ tag_ids: [5, 3] })],
      },
    });
    app.writes.answer(writeAnswers.noAnswer());
    const syncsBefore = app.server.requests.length;

    await chooseAction(tagRow('k8s'), 'Fusionner dans…');
    await press(target('kubernetes'));
    await pressAlertButton('Fusionner');
    await settle();
    expect(lastAlert()).toMatchObject({
      title: 'Serveur injoignable',
      message: 'La fusion a peut-être eu lieu. Réessayer la renvoie sans risque.',
      buttons: [
        expect.objectContaining({ text: 'Annuler' }),
        expect.objectContaining({ text: 'Réessayer' }),
      ],
    });
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    app.writes.answer(writeAnswers.ok(aTag(3, 'kubernetes', 1)));
    await pressAlertButton('Réessayer');
    await settle();

    expect(sent(app)).toEqual([
      ['POST', '/api/tags/5/merge', { target_id: 3 }],
      ['POST', '/api/tags/5/merge', { target_id: 3 }],
    ]);
    expect(app.server.requests).toHaveLength(syncsBefore + 2);
    expect(app.pathname()).toBe('/library');
  });
});

describe('An unknown merge, category or type link', () => {
  test('opens the shelves', async () => {
    for (const url of [
      '/merge/folder/1',
      '/merge/category/abc',
      '/merge/type/Bad-Key',
      '/category/0',
      '/type/edit/Bad-Key',
    ]) {
      const app = await renderApp({ content: {}, initialUrl: url });
      // As `/filter/unknown` (navigation.test.tsx): the path, not the native bar, is checked.
      expect(app.pathname()).toBe('/library');
    }
  });

  test('a known one opens its sheet', async () => {
    const app = await renderApp({
      content: { tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes')] },
      initialUrl: '/merge/tag/5',
    });
    expect(app.pathname()).toBe('/merge/tag/5');
    expect(offered()).toEqual(['kubernetes']);
  });

  test('A type with its own template says it does not merge', async () => {
    const app = await renderApp({
      content: {
        contentTypes: [
          aContentType('tutorial', 'Tuto'),
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
        ],
      },
      initialUrl: '/merge/type/tutorial',
    });

    expect(app.pathname()).toBe('/merge/type/tutorial');
    expect(screen.queryByTestId('merge-targets')).toBeNull();
    expect(screen.getByText('Ce type a son propre format : il ne se fusionne pas.')).toBeVisible();
    expect(screen.queryByText("Ce type n'existe plus.")).toBeNull();
  });
});

describe('A merge sheet closed while its write waits', () => {
  test('Annuler while a merge waits stays on the shelves', async () => {
    const app = await showShelves({
      content: { categories: [aCategory(7, 'Kubernetes'), aCategory(3, 'Infra & DevOps')] },
    });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await chooseAction(row('Kubernetes'), 'Fusionner dans…');
    await press(target('Infra & DevOps'));
    await pressAlertButton('Fusionner');

    await press(screen.getByRole('button', { name: 'Annuler' }));
    expect(app.pathname()).toBe('/library');
    held.release(writeAnswers.ok(aCategory(3, 'Infra & DevOps')));
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(shownTab()).toBe('library');
  });
});

describe('A merge sheet left open', () => {
  test('a sync after a refusal keeps the targets drawn while the copy is read again', async () => {
    // Reads of the copy made slow, so that the sheet is seen while it reads again.
    const slow = { on: false };
    const app = await showShelves({
      content: {
        tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes')],
        items: [anItem({ tag_ids: [5, 3] })],
      },
      openDb: async (db: CacheDb) => ({
        ...db,
        all: async <T,>(sql: string, params?: SqlParams): Promise<T[]> => {
          if (slow.on) {
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          return db.all<T>(sql, params);
        },
      }),
    });
    app.writes.answer(writeAnswers.problem(400));
    await chooseAction(tagRow('k8s'), 'Fusionner dans…');
    await press(target('kubernetes'));
    await pressAlertButton('Fusionner');
    await settle();
    expect(lastAlert()?.title).toBe('Hippo a refusé');

    slow.on = true;
    const sync = app.server.hold();
    app.server.answer(sync.answer);
    void app.engine.sync();
    await settle(50);
    sync.release(answers.page(lastPage({ tags: [aTag(9, 'helm')] }, 'T4')));
    // Every commit on the way is looked at, as the read of the copy is done again.
    const drawn: boolean[] = [];
    for (let i = 0; i < 150; i++) {
      drawn.push(screen.queryByTestId('merge-targets') !== null);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10);
      });
    }

    expect(drawn).not.toContain(false);
    expect(offered()).toEqual(['helm', 'kubernetes']);
  });
});
