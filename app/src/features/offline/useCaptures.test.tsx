// The surface of the captures for the screens (app-capture design D6): what a block reads and does.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import { lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, tearDown } from '@/features/offline/__fixtures__/harness';

import { SyncProvider } from './SyncProvider';
import { useCaptureActions, useCapturesToSend } from './useCaptures';

afterEach(tearDown);

function Block() {
  const { capture, removeCapture } = useCaptureActions();
  const captures = useCapturesToSend().value ?? [];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => void capture({ kind: 'note', note: 'Idée', isPrivate: false })}
      >
        <Text>capture</Text>
      </Pressable>
      <Text>{`to send ${captures.length}`}</Text>
      {captures.map((one) => (
        <Pressable
          key={one.clientId}
          accessibilityRole="button"
          onPress={() => void removeCapture(one.clientId)}
        >
          <Text>{`${one.kind} ${one.state.kind}`}</Text>
        </Pressable>
      ))}
    </>
  );
}

test('a capture shows as soon as it is kept, and goes as soon as it is removed', async () => {
  const h = await setUp();
  h.server.fallback = () => answers.page(lastPage({}, 'T1'));
  h.writes.networkOff = true;
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  await render(
    <QueryClientProvider client={queryClient}>
      <SyncProvider engine={h.engine}>
        <Block />
      </SyncProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByText('to send 0')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('capture'));
  await waitFor(() => expect(screen.getByText('note waiting')).toBeOnTheScreen());
  expect(screen.getByText('to send 1')).toBeOnTheScreen();

  await fireEvent.press(screen.getByText('note waiting'));
  await waitFor(() => expect(screen.getByText('to send 0')).toBeOnTheScreen());
  await h.engine.idle();
});
