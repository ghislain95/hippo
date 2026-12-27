// The name of a completion (hundredth-item design D3): pure, but for what it keeps while the app runs.
import { completionName, dropCompletionName } from './completionName';

/** A ULID, as the contract writes it (`api/openapi.yaml`). */
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

test('the name is kept until it is dropped, then another one is drawn', () => {
  const first = completionName();
  expect(first).toMatch(ULID);
  expect([completionName(), completionName()]).toEqual([first, first]);

  dropCompletionName();
  const second = completionName();
  expect(second).toMatch(ULID);
  expect(second).not.toBe(first);
});

test('whatever the phone draws, it is a name the server takes', () => {
  for (const drawn of [0, 0.5, 1 - Number.EPSILON]) {
    const random = jest.spyOn(Math, 'random').mockReturnValue(drawn);
    dropCompletionName();
    expect(completionName()).toMatch(ULID);
    random.mockRestore();
  }
});
