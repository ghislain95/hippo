// The native upload of an image (app-capture design D4), on the file system's fake: what is sent,
// and what comes back.
import {
  answerUploadsWith,
  fakeFileSystemModule,
  putCacheFile,
  resetFileSystem,
  type NativeUpload,
} from '@/testing/fakeFileSystem';

import { createImageUpload } from './upload';

jest.mock(
  'expo-file-system',
  () =>
    jest.requireActual<typeof import('@/testing/fakeFileSystem')>('@/testing/fakeFileSystem')
      .fakeFileSystemModule,
);

const CLIENT_ID = '01M7A5K2800000000000000000';
const BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const upload = createImageUpload({ baseUrl: 'http://hippo.test', token: 'test-token' });

let uploads: NativeUpload[] = [];
const { signal } = new AbortController();

/** The phone holds the image of the capture; the server answers `status` and `body`. */
function anImageAnswered(status: number, body: string): string {
  resetFileSystem();
  uploads = [];
  answerUploadsWith(async (seen) => {
    uploads.push(seen);
    return { status, body, headers: {} };
  });
  return putCacheFile(`captures/${CLIENT_ID}.png`, BYTES);
}

describe('uploadImage', () => {
  test('sends the bytes of the file and the fields of the contract, with the token', async () => {
    const uri = anImageAnswered(201, '{"id":"01M7A5K2800000000000000001"}');

    const answer = await upload({
      uri,
      type: 'image/png',
      fields: { user_note: 'à tester', is_private: true, client_id: CLIENT_ID, source: 'manual' },
      signal,
    });

    expect(answer).toEqual({ status: 201, body: { id: '01M7A5K2800000000000000001' } });
    expect(uploads).toEqual([
      {
        url: 'http://hippo.test/api/items',
        method: 'POST',
        headers: { Authorization: 'Bearer test-token' },
        fields: {
          user_note: 'à tester',
          is_private: 'true',
          client_id: CLIENT_ID,
          source: 'manual',
        },
        file: { field: 'image', name: `${CLIENT_ID}.png`, type: 'image/png', bytes: BYTES },
        // A background session would wait for the network instead of failing.
        sessionType: 'foreground',
        signal: expect.any(AbortSignal),
      },
    ]);
  });

  test('leaves an absent capture note out', async () => {
    const uri = anImageAnswered(201, '{}');

    await upload({
      uri,
      type: 'image/png',
      fields: { is_private: false, client_id: CLIENT_ID, source: 'manual' },
      signal,
    });

    expect(uploads[0]?.fields).toEqual({
      is_private: 'false',
      client_id: CLIENT_ID,
      source: 'manual',
    });
  });

  test('answers an error status with its problem, and null for a body that is not JSON', async () => {
    const fields = { is_private: false, client_id: CLIENT_ID, source: 'manual' } as const;
    let uri = anImageAnswered(400, '{"type":"about:blank","detail":"Format refusé."}');
    expect(await upload({ uri, type: 'image/png', fields, signal })).toEqual({
      status: 400,
      body: { type: 'about:blank', detail: 'Format refusé.' },
    });

    uri = anImageAnswered(502, '<html>Bad gateway</html>');
    expect(await upload({ uri, type: 'image/png', fields, signal })).toEqual({
      status: 502,
      body: null,
    });
  });

  test('rejects when it is cancelled, or when the file is gone', async () => {
    const fields = { is_private: false, client_id: CLIENT_ID, source: 'manual' } as const;
    const uri = anImageAnswered(201, '{}');
    answerUploadsWith(
      (seen) =>
        new Promise((_, reject) => {
          seen.signal?.addEventListener('abort', () => reject(new Error('cancelled')));
        }),
    );
    const controller = new AbortController();
    const sending = upload({ uri, type: 'image/png', fields, signal: controller.signal });
    controller.abort();
    await expect(sending).rejects.toThrow();

    new fakeFileSystemModule.File(uri).delete();
    await expect(upload({ uri, type: 'image/png', fields, signal })).rejects.toThrow();
  });
});
