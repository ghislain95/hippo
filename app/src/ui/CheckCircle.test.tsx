import { render, screen } from '@testing-library/react-native';

import { setFontScale } from '@/features/library/__fixtures__/entries';

import { CheckCircle } from './CheckCircle';

afterEach(() => setFontScale());

test('the check mark stays in its circle at the accessibility sizes', async () => {
  await setFontScale(3);
  await render(<CheckCircle checked />);

  const [symbol] = screen.root?.queryAll((node) => /SymbolModule/.test(node.type)) ?? [];
  const circle = screen.root?.props.style.flat() as { width?: number }[];

  expect(symbol?.props.size).toBeLessThan(circle.find(({ width }) => width)?.width ?? 0);
});
