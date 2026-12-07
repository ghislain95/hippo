import { Alert, type AlertButton } from 'react-native';

import { askName } from './dialogs';

afterEach(() => jest.restoreAllMocks());

/** The texts of the buttons of the prompt shown. */
function promptButtons(): (string | undefined)[] {
  const prompt = jest.mocked(Alert.prompt).mock.calls.at(-1);
  return ((prompt?.[2] ?? []) as AlertButton[]).map((button) => button.text);
}

describe('askName', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'prompt').mockImplementation(() => undefined);
  });

  test('confirms with « Renommer » without a verb', () => {
    void askName({ title: 'Renommer le type', defaultValue: 'Tuto' });
    expect(promptButtons()).toEqual(['Annuler', 'Renommer']);
  });

  test('confirms with the verb given', () => {
    void askName({ title: 'Renommer et accepter', defaultValue: 'Tuto', verb: 'Accepter' });
    expect(promptButtons()).toEqual(['Annuler', 'Accepter']);
  });
});
