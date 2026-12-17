import { render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { RowGroup } from './RowGroup';

const mounted = jest.fn<void, [string]>();

function Row({ name }: { name: string }) {
  useEffect(() => mounted(name), [name]);
  return <Text>{name}</Text>;
}

test('a row that comes above the others does not draw them anew', async () => {
  const group = (names: string[]) => (
    <RowGroup title="Groupe">
      {names.map((name) => (
        <Row key={name} name={name} />
      ))}
      <Row name="Dernière" />
    </RowGroup>
  );
  await render(group(['Zinc']));

  await screen.rerender(group(['Cuivre', 'Zinc']));

  expect(mounted.mock.calls).toEqual([['Zinc'], ['Dernière'], ['Cuivre']]);
});
