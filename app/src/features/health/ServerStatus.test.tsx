import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { createApiClient } from '@/api/client';

import { ServerStatus } from './ServerStatus';
import { HEALTH_TIMEOUT_MS } from './useHealth';

async function renderWithQuery(ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return await render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

function pendingServer() {
  return createApiClient({
    baseUrl: 'http://hippo.test',
    token: 'test-token-0123456789abcdef012345',
    fetch: () => new Promise<Response>(() => {}),
  });
}

describe('ServerStatus', () => {
  it('tells that the server is being checked until it answers', async () => {
    await renderWithQuery(<ServerStatus client={pendingServer()} />);

    expect(screen.getByText('Vérification du serveur…')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps no timer once it is no longer shown', async () => {
    const set = jest.spyOn(globalThis, 'setTimeout');
    const clear = jest.spyOn(globalThis, 'clearTimeout');
    await renderWithQuery(<ServerStatus client={pendingServer()} />);
    const index = set.mock.calls.findIndex(([, ms]) => ms === HEALTH_TIMEOUT_MS);
    expect(index).toBeGreaterThanOrEqual(0);
    const timer = set.mock.results[index]?.value;

    await screen.unmount();

    expect(clear).toHaveBeenCalledWith(timer);
    jest.restoreAllMocks();
  });
});
