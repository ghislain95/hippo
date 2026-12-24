// What is said of a capture once the sheet is closed (capture-screen, capture-and-states design
// D5), on the real routes.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers, type FakeWrites, type WriteAnswer } from '@/testing/fakeWrites';
import { alertsShown, renderApp, settle, textOf, type App } from '@/testing/renderApp';

import {
  captureImage,
  captureLink,
  captureNote,
  lines,
  openSheet,
  received,
  saveButton,
  sheetIsOpen,
  turnPrivateOn,
  typeIn,
  URL_FIELD,
} from './__fixtures__/sheet';

const LINK = 'https://example.com/a';
const FILED = 'Enregistré. Hippo le range dans la nuit.';
const PRIVATE = 'Enregistré. Privé : il attend dans À trier.';
const KEPT = "Gardé sur l'iPhone. Il partira dès que possible.";
const REFUSED = 'Hippo a refusé cette capture. La raison est dans « À envoyer ».';
const SENDING = 'Envoi en cours…';
const MESSAGES = [FILED, PRIVATE, KEPT, REFUSED, SENDING];

const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

beforeEach(() => {
  announced.mockClear();
});

afterEach(async () => {
  await tearDown();
});

const plain = (text: string) => text.replaceAll('\u00a0', ' ');

/** The message shown above the tabs; null without any. */
function shown(): string | null {
  const toast = screen.queryByTestId('toast');
  return toast === null ? null : plain(textOf(toast));
}

/** Every message said of a capture since the beginning of the test, in order. */
const said = () =>
  announced.mock.calls.map(([text]) => plain(text)).filter((text) => MESSAGES.includes(text));

const answering =
  (...given: WriteAnswer[]) =>
  (writes: FakeWrites) => {
    writes.answer(...given);
  };
/** A server whose first answer to a capture comes when it is released. */
function held(): { writes: (writes: FakeWrites) => void; release: (answer: WriteAnswer) => void } {
  let release: (answer: WriteAnswer) => void = () => undefined;
  return {
    writes: (writes) => {
      const first = writes.hold();
      release = first.release;
      writes.answer(first.answer);
    },
    release: (answer) => release(answer),
  };
}
/** The captures the server has not accepted. */
const unsent = async (app: App) =>
  (await app.captures.all()).filter(({ acceptedMs }) => acceptedMs === null);
const accepting = (writes: FakeWrites) => {
  writes.fallback = () => writeAnswers.created(anItem({ url: LINK }));
};

/** « Enregistrer » pressed on a link typed in the sheet, then the time it takes to keep it. */
async function saveLink({ isPrivate = false } = {}): Promise<void> {
  await openSheet();
  await typeIn(URL_FIELD, LINK);
  if (isPrivate) {
    await turnPrivateOn();
  }
  await fireEvent.press(saveButton());
  await settle(0);
}

/** The server of the captures answers again, and what waits is sent. */
async function backOnline(app: App): Promise<void> {
  app.writes.networkOff = false;
  accepting(app.writes);
  await app.syncs({});
  await settle();
}

describe('What became of a capture is said once the sheet is closed', () => {
  test('A capture the server accepts is said', async () => {
    const app = await renderApp({ content: {}, writes: accepting });

    await saveLink();
    expect(sheetIsOpen(app)).toBe(false);
    expect(received(app)).toHaveLength(1);
    // The answer came at once: the sheet is still leaving the screen.
    await settle(350);
    expect(shown()).toBeNull();
    await settle(50);
    expect(shown()).toBe(FILED);

    // Once, whatever follows; then it leaves.
    await settle(4_900);
    expect(shown()).toBe(FILED);
    await settle(200);
    expect(shown()).toBeNull();
    await app.syncs({});
    await settle(2_000);
    expect(said()).toEqual([FILED]);
  });

  test('A private capture is said without the filing of the night', async () => {
    await renderApp({ content: {}, writes: accepting });

    await captureNote('Idée', { isPrivate: true });
    expect(shown()).toBe(PRIVATE);

    await settle(10_000);
    expect(said()).toEqual([PRIVATE]);
    expect(announced.mock.calls.flat().join()).not.toMatch(/range|nuit/);
  });

  test('A photo still being sent is said so', async () => {
    const sending = held();
    const app = await renderApp({ content: {}, writes: sending.writes });

    await captureImage(app, 'capture.png');
    await settle(1_000);
    expect(shown()).toBeNull();
    await settle(50);
    expect(shown()).toBe(SENDING);
    expect(lines()).toEqual([expect.stringMatching(/Envoi…$/)]);

    // Accepted while the message is still there: it says nothing false, and nothing more is said.
    await settle(1_500);
    sending.release(writeAnswers.created(anItem({ kind: 'image' })));
    await settle(1_000);
    expect(shown()).toBe(SENDING);
    await app.syncs({});
    await settle(10_000);

    expect(await unsent(app)).toEqual([]);
    expect(said()).toEqual([SENDING]);
  });

  test('A photo refused after a while sends to its reason', async () => {
    const sending = held();
    const app = await renderApp({ content: {}, writes: sending.writes });
    await captureImage(app, 'capture.png');
    await settle(1_100);
    expect(shown()).toBe(SENDING);

    await settle(1_500);
    sending.release(writeAnswers.problem(413, 'about:blank', 'Image trop lourde.'));
    await settle();

    expect(shown()).toBe(REFUSED);
    expect(lines()).toEqual([expect.stringMatching(/Refusée : Image trop lourde\.$/)]);
    await settle(10_000);
    expect(said()).toEqual([SENDING, REFUSED]);
  });

  test('A sending that ends without answer is said kept on the iPhone', async () => {
    const app = await renderApp({ content: {}, writes: answering(writeAnswers.never()) });
    await captureLink(LINK);
    await settle(1_100);
    expect(shown()).toBe(SENDING);
    // The request is given up 15 seconds after it left.
    await settle(13_000);
    expect(said()).toEqual([SENDING]);

    await settle(1_000);
    expect(shown()).toBe(KEPT);
    expect(lines()).toEqual([expect.stringMatching(/Pas encore envoyée/)]);

    // Once, whatever becomes of the next sending.
    await settle(10_000);
    await backOnline(app);
    await settle(10_000);
    expect(received(app)).toHaveLength(2);
    expect(await unsent(app)).toEqual([]);
    expect(said()).toEqual([SENDING, KEPT]);
  });

  test('a sending cut is said kept, and a refusal of the next one is not said', async () => {
    const sending = held();
    const app = await renderApp({ content: {}, writes: sending.writes });
    await captureLink(LINK);
    await settle(1_100);
    sending.release(writeAnswers.noAnswer());
    await settle();
    expect(shown()).toBe(KEPT);

    app.writes.answer(writeAnswers.problem(400));
    await app.syncs({});
    await settle(10_000);

    expect(received(app)).toHaveLength(2);
    expect(said()).toEqual([SENDING, KEPT]);
  });

  test('another capture made meanwhile does not hide the refusal of a photo', async () => {
    const sending = held();
    const app = await renderApp({ content: {}, writes: sending.writes });
    await captureImage(app, 'capture.png');
    await settle(1_100);
    expect(shown()).toBe(SENDING);
    await captureLink(LINK);
    await settle(1_100);
    expect(said()).toEqual([SENDING, KEPT]);

    accepting(app.writes);
    sending.release(writeAnswers.problem(413));
    await settle(10_000);

    expect(said()).toEqual([SENDING, KEPT, REFUSED]);
  });

  test('a duplicate answered after « Envoi en cours… » is said by its own message only', async () => {
    const item = anItem({ url: LINK, created_at: '2026-12-01T10:00:00Z' });
    const sending = held();
    await renderApp({ content: { items: [item] }, writes: sending.writes });
    await captureLink(LINK);
    await settle(1_100);
    sending.release(writeAnswers.ok(item));
    await settle(10_000);

    expect(alertsShown().map(({ title }) => title)).toEqual(['Déjà dans Hippo']);
    expect(said()).toEqual([SENDING]);
  });

  test('a link that waits behind a photo being sent is said kept', async () => {
    const sending = held();
    const app = await renderApp({ content: {}, writes: sending.writes });
    await captureImage(app, 'capture.png');
    await settle(10_000);
    await captureLink(LINK);
    await settle(1_100);

    expect(received(app)).toHaveLength(1);
    expect(said()).toEqual([SENDING, KEPT]);
  });

  test('an answer that comes while the queue is read is the only one said', async () => {
    const sending = held();
    const app = await renderApp({ content: {}, writes: sending.writes });
    await captureLink(LINK);
    await settle(1_000);
    // The reading of the queue, at 1.5 s, lasts until the answer has come.
    const read = app.engine.capturesToSend;
    let free: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => (free = resolve));
    jest.spyOn(app.engine, 'capturesToSend').mockImplementation(() => slow.then(read));
    await settle(100);
    expect(said()).toEqual([]);

    sending.release(writeAnswers.problem(400));
    await settle();
    expect(said()).toEqual([REFUSED]);
    await act(async () => free());
    await settle(10_000);

    expect(said()).toEqual([REFUSED]);
  });

  test('A capture taken back at once is not said kept', async () => {
    const app = await renderApp({
      content: {},
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await saveLink();
    await settle(1_000);
    const [capture] = await app.captures.all();
    expect(await app.engine.removeCapture(capture!.clientId)).toBe(true);
    await settle(10_000);

    expect(said()).toEqual([]);
  });

  test('a touch closes the message, which covers the screen at the largest text size', async () => {
    await renderApp({ content: {}, writes: answering(writeAnswers.problem(400)) });
    await captureLink(LINK);
    expect(shown()).toBe(REFUSED);

    await fireEvent(screen.getByText(/^Hippo a refusé/), 'touchEnd');

    expect(shown()).toBeNull();
  });

  test('A capture without answer is said kept on the iPhone', async () => {
    const app = await renderApp({
      content: {},
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await saveLink();
    await settle(1_450);
    expect(shown()).toBeNull();
    await settle(50);
    expect(shown()).toBe(KEPT);

    await settle(60_000);
    await backOnline(app);
    await settle(2_000);

    expect(received(app)).toHaveLength(1);
    expect(shown()).toBeNull();
    expect(said()).toEqual([KEPT]);
  });

  test.each([401, 500])(
    'a server that answers %d has not refused the capture: it is kept',
    async (status) => {
      await renderApp({ content: {}, writes: answering(writeAnswers.problem(status)) });
      await captureLink(LINK, { isPrivate: true });
      await settle(1_500);
      expect(said()).toEqual([KEPT]);
    },
  );

  test('A refused capture sends to its reason', async () => {
    await renderApp({
      content: {},
      writes: answering(writeAnswers.problem(400, 'about:blank', 'Lien trop long.')),
    });

    await captureLink(LINK);

    expect(shown()).toBe(REFUSED);
    expect(lines()).toEqual(['Lien, example.com/a, Refusée : Lien trop long.']);
    await settle(10_000);
    expect(said()).toEqual([REFUSED]);
  });

  test('A duplicate has one message only', async () => {
    const item = anItem({ url: LINK, created_at: '2026-12-01T10:00:00Z' });
    await renderApp({ content: { items: [item] }, writes: answering(writeAnswers.ok(item)) });

    await captureLink(LINK);
    await settle(10_000);

    expect(alertsShown().map(({ title }) => title)).toEqual(['Déjà dans Hippo']);
    expect(said()).toEqual([]);
  });

  test('Two captures in a row have each their message', async () => {
    await renderApp({ content: {}, writes: accepting });

    await captureLink(LINK);
    expect(shown()).toBe(FILED);
    await captureNote('Idée', { isPrivate: true });
    expect(shown()).toBe(PRIVATE);

    await settle(10_000);
    expect(said()).toEqual([FILED, PRIVATE]);
  });

  test('a capture is told by its own answer, not by the one of the capture before', async () => {
    const app = await renderApp({
      content: {},
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await captureNote('Première', { isPrivate: true });
    await settle(10_000);
    expect(said()).toEqual([KEPT]);

    // The first leaves with the second, which the server refuses.
    app.writes.networkOff = false;
    app.writes.answer(writeAnswers.created(anItem()), writeAnswers.problem(400));
    await captureLink(LINK);
    await settle(10_000);

    expect(received(app)).toHaveLength(2);
    expect(said()).toEqual([KEPT, REFUSED]);
  });

  test('a photo is said as the rest', async () => {
    const app = await renderApp({ content: {}, writes: accepting });
    await captureImage(app, 'capture.png');
    expect(said()).toEqual([FILED]);
  });

  test('a capture sent by the app opened again says nothing', async () => {
    const killed = await renderApp({
      content: {},
      writes: answering(writeAnswers.never()),
    });
    await captureLink(LINK);
    expect(received(killed)).toHaveLength(1);

    const app = await renderApp({ relaunch: killed, writes: accepting });
    await settle(10_000);

    expect(received(app)).toHaveLength(1);
    expect(said()).toEqual([]);
  });

  test('a capture that cannot be kept is not said kept', async () => {
    const app = await renderApp({ content: {}, openQueue: async () => null, writes: accepting });
    await saveLink();
    await act(async () => jest.advanceTimersByTimeAsync(10_000));

    expect(sheetIsOpen(app)).toBe(true);
    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(said()).toEqual([]);
  });
});
