// The capture logs nothing (capture-screen, app-capture design D12, ADR-0027).
import { TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { failCopies } from '@/testing/fakeFileSystem';
import { pickerAnswers } from '@/testing/fakeImagePicker';
import { writeAnswers } from '@/testing/fakeWrites';
import { fillClipboard, press, renderApp, settle } from '@/testing/renderApp';
import { screen } from 'expo-router/testing-library';

import {
  captureImage,
  captureLink,
  captureNote,
  formTab,
  openSheet,
  received,
  save,
} from './__fixtures__/sheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The capture logs nothing', () => {
  test('A capture leaves no trace in the logs', async () => {
    const printed = captureConsole();
    const app = await renderApp({
      content: {},
      writes: (writes) => {
        writes.fallback = () => writeAnswers.problem(500, 'about:blank', 'marker-detail');
      },
    });
    await captureNote('marker-note', { isPrivate: true });
    await captureLink('https://marker.example/a');
    await captureImage(app, 'marker.heic');
    expect(received(app).length).toBeGreaterThan(0);

    app.writes.fallback = () => writeAnswers.problem(400, 'about:blank', 'marker-detail');
    await app.syncs({});
    await settle();
    const ids = (await app.captures.all()).map(({ clientId, refusal }) => {
      expect(refusal).toEqual({ status: 400, detail: 'marker-detail' });
      return clientId;
    });
    expect(ids).toHaveLength(3);

    // What fails before the queue: the clipboard, the picker, the copy of the photo.
    await openSheet();
    fillClipboard(new Error('marker'));
    await press(screen.getByRole('button', { name: 'Coller' }));
    app.picker.answer(pickerAnswers.unreadable(), pickerAnswers.photo('marker.png'));
    await press(formTab('Image'));
    await press(screen.getByRole('button', { name: 'Choisir une photo' }));
    failCopies(true);
    await save();

    const output = printed();
    expect(output).not.toMatch(/marker/i);
    expect(output).not.toContain(TEST_TOKEN);
    for (const id of ids) {
      expect(output).not.toContain(id);
    }
  });
});
