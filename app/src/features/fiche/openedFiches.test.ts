import { QueryClient } from '@tanstack/react-query';

import { markOpened, wasOpened } from './openedFiches';

const FIRST = '2026-12-01T03:00:00Z';
const SECOND = '2026-12-02T03:00:00Z';

test('a fiche is opened once it is marked, and another analysis of its item is not', () => {
  const client = new QueryClient();
  expect(wasOpened(client, 'item-1', FIRST)).toBe(false);

  markOpened(client, 'item-1', FIRST);

  expect(wasOpened(client, 'item-1', FIRST)).toBe(true);
  expect(wasOpened(client, 'item-1', SECOND)).toBe(false);
  expect(wasOpened(client, 'item-2', FIRST)).toBe(false);
});

test('what was opened goes with the client: another one starts with nothing', () => {
  const client = new QueryClient();
  markOpened(client, 'item-1', FIRST);

  expect(wasOpened(new QueryClient(), 'item-1', FIRST)).toBe(false);
});
