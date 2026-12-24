import { act } from 'expo-router/testing-library';

import {
  aCategory,
  aContentType,
  anItem,
  lastPage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  answerPrompt,
  press,
  pressAlertButton,
  renderApp,
  settle,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import {
  analysed,
  at,
  bottomDone,
  copyWithBlock,
  headerDone,
  inReview,
  MONDAY,
  passAll,
  rowTitles,
  sentWrites,
  showList,
  showReview,
  TITLE,
  today,
} from './__fixtures__/review';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const UNTIL = '2026-12-07T02:01:00.1Z';
const DONE = { last_review_at: '2026-12-07T02:01:00.100Z' };
const completion = (until = UNTIL) => ['POST', '/api/review/done', { reviewed_until: until }];
const lastAlert = () => alertsShown().at(-1);

async function pressDone(which: 'header' | 'bottom' = 'header') {
  const found = which === 'header' ? headerDone() : bottomDone();
  if (found === null) {
    throw new Error(`No « Terminer » in the ${which}`);
  }
  await press(found);
  await settle();
}

describe('Terminer completes the review with the date it was answered', () => {
  test('Terminer sends the date the review answered', async () => {
    const app = await showReview(
      aReview({ items: analysed('02:00', '02:01'), reviewed_until: UNTIL }),
    );
    app.writes.answer(writeAnswers.ok(DONE));
    const syncsBefore = app.server.requests.length;

    await pressDone('header');

    expect(Date.now()).toBeGreaterThan(Date.parse(UNTIL));
    expect(sentWrites(app)).toEqual([completion()]);
    expect(alertsShown()).toEqual([]);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(app.pathname()).toBe('/');
  });

  test('Terminer la revue below the items does the same', async () => {
    const app = await showList(aReview({ items: analysed('02:00'), reviewed_until: UNTIL }));
    app.writes.answer(writeAnswers.ok(DONE));

    await pressDone('bottom');

    expect(sentWrites(app)).toEqual([completion()]);
    expect(app.pathname()).toBe('/');
  });

  test('Terminer la revue on the last page does the same', async () => {
    const app = await showReview(
      aReview({ items: analysed('02:00', '02:01'), reviewed_until: UNTIL }),
    );
    app.writes.answer(writeAnswers.ok(DONE));
    await passAll();

    await pressDone('bottom');

    expect(sentWrites(app)).toEqual([completion()]);
    expect(app.pathname()).toBe('/');
  });

  test('Terminer leaves untreated proposals untouched', async () => {
    const kubernetes = aCategory(7, 'Kubernetes', { status: 'proposed', item_count: 1 });
    const app = await showReview(
      aReview({
        items: analysed('02:00'),
        proposed_categories: [kubernetes],
        reviewed_until: UNTIL,
      }),
      { content: copyWithBlock({ categories: [kubernetes] }) },
    );
    app.writes.answer(writeAnswers.ok(DONE));

    await pressDone();

    expect(sentWrites(app)).toEqual([completion()]);
  });

  test('The block disappears once the sync brings the new review date', async () => {
    const items = analysed('02:00');
    const app = await renderApp({
      now: MONDAY,
      content: { items, lastReviewAt: at('01:00') },
      writes: (writes) =>
        writes.answer(
          writeAnswers.ok(
            aReview({ items, last_review_at: at('01:00'), reviewed_until: at('02:00') }),
          ),
        ),
    });
    await press(today().getByRole('button', { name: /^Faire la revue, / }));
    await settle();
    app.writes.answer(writeAnswers.ok({ last_review_at: at('02:00') }));
    app.server.answer(answers.page(lastPage({ lastReviewAt: at('02:00') }, 'T5')));

    await pressDone();

    expect(sentWrites(app)).toEqual([completion(at('02:00'))]);
    expect(app.pathname()).toBe('/');
    expect(today().queryByText(TITLE)).toBeNull();
  });

  test('An item analysed during the review keeps the block', async () => {
    const items = analysed('02:00', '02:01');
    const app = await renderApp({
      now: MONDAY,
      content: { items, lastReviewAt: at('01:00') },
      writes: (writes) =>
        writes.answer(
          writeAnswers.ok(
            aReview({ items, last_review_at: at('01:00'), reviewed_until: at('02:01') }),
          ),
        ),
    });
    await press(today().getByRole('button', { name: /^Faire la revue, / }));
    await settle();
    await app.syncs({ items: [anItem({ analyzed_at: at('09:00') })] });
    app.writes.answer(writeAnswers.ok({ last_review_at: at('02:01') }));
    app.server.answer(answers.page(lastPage({ lastReviewAt: at('02:01') }, 'T5')));

    await pressDone();

    expect(sentWrites(app)).toEqual([completion(at('02:01'))]);
    expect(app.pathname()).toBe('/');
    expect(today().getByText(TITLE)).toBeVisible();
    expect(today().getByText("J'ai rangé 1 élément.")).toBeVisible();
  });

  test('A review without any date goes back without sending', async () => {
    const app = await showReview(
      aReview({
        last_review_at: null,
        reviewed_until: null,
        proposed_content_types: [
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', item_count: 0 }),
        ],
      }),
    );
    const syncsBefore = app.server.requests.length;

    await pressDone();

    expect(sentWrites(app)).toEqual([]);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(app.pathname()).toBe('/');
  });
});

describe('A completion without answer can be sent again with the same date', () => {
  test('A lost completion is sent again with the same date', async () => {
    const app = await showReview(aReview({ items: analysed('02:00'), reviewed_until: UNTIL }));
    app.writes.answer(writeAnswers.noAnswer(), writeAnswers.ok(DONE));

    await pressDone();
    expect(lastAlert()).toMatchObject({
      title: 'Pas de réseau',
      message: "La revue n'a peut-être pas été enregistrée. Réessayer la renvoie sans risque.",
    });
    expect(lastAlert()?.buttons.map((b) => b.text)).toEqual(['Annuler', 'Réessayer']);
    await pressAlertButton('Réessayer');
    await settle();

    expect(sentWrites(app)).toEqual([completion(), completion()]);
    expect(app.pathname()).toBe('/');
  });

  test('Terminer offline stays on the review', async () => {
    const app = await showList(aReview({ items: analysed('02:00'), reviewed_until: UNTIL }));
    app.writes.answer(writeAnswers.noAnswer());

    await pressDone();
    expect(lastAlert()?.title).toBe('Pas de réseau');
    await pressAlertButton('Annuler');
    await settle(60_000);

    expect(app.pathname()).toBe('/review');
    expect(rowTitles()).toHaveLength(1);
    expect(sentWrites(app)).toEqual([completion()]);
  });

  test('A refused completion is said', async () => {
    const app = await showList(aReview({ items: analysed('02:00') }));
    app.writes.answer(writeAnswers.problem(400, 'about:blank', 'Corps invalide.'));

    await pressDone();

    expect(lastAlert()).toMatchObject({ title: 'Hippo a refusé', message: 'Corps invalide.' });
    expect(app.pathname()).toBe('/review');
    expect(rowTitles()).toHaveLength(1);
  });

  test('A refused token is said', async () => {
    const app = await showReview(aReview({ items: analysed('02:00') }));
    app.writes.answer(writeAnswers.problem(401));

    await pressDone();

    expect(lastAlert()).toMatchObject({
      title: 'Accès refusé',
      message: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
    });
    expect(app.pathname()).toBe('/review');
  });
});

describe('The review logs nothing', () => {
  test('The review logs no content', async () => {
    const printed = captureConsole();
    const tatin = anItem({ title: 'Tarte tatin', analyzed_at: at('02:00') });
    const pastry = aCategory(9, 'Pâtisserie', {
      status: 'proposed',
      item_count: 1,
      proposal_reason: 'Plusieurs desserts.',
    });
    const app = await showReview(
      aReview({ items: [tatin], proposed_categories: [pastry], reviewed_until: UNTIL }),
      { content: copyWithBlock({ items: [tatin], categories: [pastry] }) },
    );
    app.writes.answer(
      writeAnswers.problem(409, 'urn:hippo:problem:name-taken'),
      writeAnswers.noAnswer(),
    );

    await press(inReview().getByRole('button', { name: 'Renommer Pâtisserie' }));
    await answerPrompt('Desserts', 'Accepter');
    await settle();
    await pressDone();
    await pressAlertButton('Annuler');
    await act(async () => undefined);

    expect(sentWrites(app)).toHaveLength(2);
    for (const secret of ['Tarte tatin', 'Pâtisserie', 'Desserts', 'desserts', UNTIL]) {
      expect(printed()).not.toContain(secret);
    }
  });
});
