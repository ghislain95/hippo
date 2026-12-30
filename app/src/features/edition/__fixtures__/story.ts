// What the scenarios of the screen of an event read of it: the event in front, its place, the marks
// that wait. Used by tests only.
import { within } from 'expo-router/testing-library';

import { writeAnswers } from '@/testing/fakeWrites';
import { textOf, topBarItems, type App, type AppOptions } from '@/testing/renderApp';

import { top } from './edition';
import { control } from './keep';

export const GONE = "Cette édition n'est plus disponible.";

/** A server that does not answer the writes either. */
export const silent: AppOptions['writes'] = (writes) => {
  writes.fallback = () => writeAnswers.noAnswer();
};

/** The marks waiting in the queue. */
export const queued = async (app: App) =>
  (await app.marks.all()).map(({ storyId, field, value }) => ({ storyId, field, value }));

/** These events, read, as `queued` has them. */
export const readOf = (...ids: number[]) =>
  ids.map((storyId) => ({ storyId, field: 'read', value: true }));

/** The title of the event shown, as a header. */
export const titleShown = () =>
  top()
    .getAllByRole('header')
    .find((node) => node.props.accessibilityLabel !== undefined)!;
export const shownTitle = () => String(titleShown().props.accessibilityLabel);

/** « 3 sur 9 », or « Fin », the text of the item at the right of the bar; null without it. */
export const placeShown = () => topBarItems('today')[0]?.title ?? null;

/** A line of the menu that opens from the place, which jest draws always open. */
export const way = (name: 'Suivante' | 'Précédente' | 'Fin') =>
  top().queryByRole('button', { name });

/** What a button of the bar says: the word it had, which fades, is hidden (`Turned`). */
const wordOf = (button: ReturnType<typeof control>) =>
  within(button).getAllByText(/./).map(textOf).join('');

/** What the bar at the bottom says of the event in front, in order: « Gardée », « Suivre »… */
export const barWords = () =>
  within(top().getByTestId('action-bar')).getAllByRole('button').map(wordOf);
/** Those that are done, as VoiceOver is told. */
export const barDone = () =>
  within(top().getByTestId('action-bar'))
    .getAllByRole('button')
    .filter((one) => one.props.accessibilityState?.selected === true)
    .map(wordOf);

/** Whether the event in front is one made unread: « Non lue », as its bar says it. */
export const madeUnread = () => control('Non lue').props.accessibilityState?.selected === true;
