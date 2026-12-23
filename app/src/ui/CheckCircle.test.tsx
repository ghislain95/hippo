import { render, screen } from '@testing-library/react-native';

import { setFontScale } from '@/features/library/__fixtures__/entries';

import { CheckCircle } from './CheckCircle';
import { contrast } from './colour';

afterEach(() => setFontScale());

test('the check mark stays in its circle at the accessibility sizes', async () => {
  await setFontScale(3);
  await render(<CheckCircle checked />);

  const [symbol] = screen.root?.queryAll((node) => /SymbolModule/.test(node.type)) ?? [];
  const circle = screen.root?.props.style.flat() as { width?: number }[];

  expect(symbol?.props.size).toBeLessThan(circle.find(({ width }) => width)?.width ?? 0);
});

test.each(['#FFF3B0', '#3A5BC7'])('the check mark is seen on %s', async (colour) => {
  await render(<CheckCircle checked colour={colour} />);

  const [symbol] = screen.root?.queryAll((node) => /SymbolModule/.test(node.type)) ?? [];

  expect(contrast(String(symbol?.props.tintColor), colour)).toBeGreaterThanOrEqual(3);
});
