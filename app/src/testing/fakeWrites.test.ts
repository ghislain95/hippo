import { TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';

import { FakeWrites, writeAnswers } from './fakeWrites';

describe('FakeWrites, the fake server of the management writes', () => {
  test('records a PATCH with its method, path, parsed body and token, and answers its script', async () => {
    const writes = new FakeWrites();
    writes.answer(writeAnswers.ok({ id: 7, status: 'active' }));

    const answer = await writes.client.PATCH('/api/categories/{category_id}', {
      params: { path: { category_id: 7 } },
      body: { status: 'active' },
    });

    expect(answer.response.status).toBe(200);
    expect(answer.data).toEqual({ id: 7, status: 'active' });
    expect(writes.requests).toEqual([
      {
        method: 'PATCH',
        path: '/api/categories/7',
        body: { status: 'active' },
        authorization: `Bearer ${TEST_TOKEN}`,
        aborted: false,
      },
    ]);
  });

  test('records the name of a completion, and none for a request that has none', async () => {
    const writes = new FakeWrites();
    const done = { last_review_at: '2026-12-07T02:01:00.100Z', hundred: null };
    writes.answer(writeAnswers.ok(done), writeAnswers.ok(done));
    const body = { reviewed_until: '2026-12-07T02:01:00.1Z' };

    await writes.client.POST('/api/review/done', {
      params: { header: { 'Completion-Id': '01JB8Z6Q4M1X2Y3Z4A5B6C7D8E' } },
      body,
    });
    await writes.client.POST('/api/review/done', { body });

    expect(writes.requests.map(({ completionId }) => completionId)).toEqual([
      '01JB8Z6Q4M1X2Y3Z4A5B6C7D8E',
      undefined,
    ]);
  });

  test('answers a problem as problem+json, and 204 without a body', async () => {
    const writes = new FakeWrites();
    writes.answer(
      writeAnswers.problem(409, 'urn:hippo:problem:name-taken', 'Ce nom est pris.'),
      writeAnswers.noContent(),
    );

    const taken = await writes.client.POST('/api/categories', { body: { name: 'Jardin' } });
    const deleted = await writes.client.DELETE('/api/categories/{category_id}', {
      params: { path: { category_id: 9 } },
    });

    expect(taken.response.status).toBe(409);
    expect(taken.response.headers.get('Content-Type')).toBe('application/problem+json');
    expect(taken.error).toEqual({
      type: 'urn:hippo:problem:name-taken',
      title: 'Problem',
      status: 409,
      detail: 'Ce nom est pris.',
    });
    expect(deleted.response.status).toBe(204);
    expect(writes.requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['POST', '/api/categories', { name: 'Jardin' }],
      ['DELETE', '/api/categories/9', null],
    ]);
  });

  test('a noAnswer rejects the request', async () => {
    const writes = new FakeWrites();
    writes.answer(writeAnswers.noAnswer());

    await expect(
      writes.client.POST('/api/tags/{tag_id}/merge', {
        params: { path: { tag_id: 5 } },
        body: { target_id: 3 },
      }),
    ).rejects.toThrow('Network request failed');
    expect(writes.requests).toHaveLength(1);
  });

  test('a never ends only when the request is aborted', async () => {
    const writes = new FakeWrites();
    writes.answer(writeAnswers.never());
    const controller = new AbortController();

    const sent = writes.client.DELETE('/api/categories/{category_id}', {
      params: { path: { category_id: 9 } },
      signal: controller.signal,
    });
    await writes.receivedRequests(1);
    expect(writes.requests[0]?.aborted).toBe(false);
    controller.abort();

    await expect(sent).rejects.toThrow();
    expect(writes.requests[0]?.aborted).toBe(true);
  });

  test('a held answer is given when the test releases it', async () => {
    const writes = new FakeWrites();
    const held = writes.hold();
    writes.answer(held.answer);

    const sent = writes.client.PATCH('/api/tags/{tag_id}', {
      params: { path: { tag_id: 8 } },
      body: { name: 'Kubernetes Helm' },
    });
    await writes.receivedRequests(1);
    held.release(writeAnswers.ok({ id: 8, name: 'kubernetes-helm', item_count: 1 }));

    expect((await sent).data).toEqual({ id: 8, name: 'kubernetes-helm', item_count: 1 });
  });

  test('without network a request rejects at once and is not recorded', async () => {
    const writes = new FakeWrites();
    writes.answer(writeAnswers.ok({ id: 7, status: 'active' }));
    writes.networkOff = true;

    await expect(
      writes.client.PATCH('/api/categories/{category_id}', {
        params: { path: { category_id: 7 } },
        body: { status: 'active' },
      }),
    ).rejects.toThrow('Network request failed');
    expect(writes.requests).toHaveLength(0);

    writes.networkOff = false;
    const answer = await writes.client.PATCH('/api/categories/{category_id}', {
      params: { path: { category_id: 7 } },
      body: { status: 'active' },
    });
    // The script was kept for the first request that reaches the server.
    expect(answer.response.status).toBe(200);
    expect(writes.requests).toHaveLength(1);
  });

  test('a request the script does not cover is refused', async () => {
    const writes = new FakeWrites();

    const answer = await writes.client.POST('/api/categories', { body: { name: 'Jardin' } });

    expect(answer.response.status).toBe(599);
  });

  test('an upload takes the same script and is recorded among the requests', async () => {
    const writes = new FakeWrites();
    const upload = {
      url: 'http://hippo.test/api/items',
      method: 'POST',
      headers: { Authorization: 'Bearer t' },
      fields: { is_private: 'false' },
      file: { field: 'image', name: 'a.png', type: 'image/png', bytes: new Uint8Array([1]) },
      sessionType: 'foreground',
      signal: undefined,
    };
    writes.answer(writeAnswers.created({ id: 'A' }), writeAnswers.noAnswer());

    expect(await writes.receiveUpload(upload)).toEqual({
      status: 201,
      body: '{"id":"A"}',
      headers: {},
    });
    await expect(writes.receiveUpload(upload)).rejects.toThrow();
    writes.networkOff = true;
    await expect(writes.receiveUpload(upload)).rejects.toThrow('UnableToUpload');

    expect(writes.requests).toHaveLength(2);
    expect(writes.requests[0]).toEqual({
      method: 'POST',
      path: '/api/items',
      body: {
        is_private: 'false',
        image: { name: 'a.png', type: 'image/png', bytes: new Uint8Array([1]) },
      },
      authorization: 'Bearer t',
      aborted: false,
    });
  });
});
