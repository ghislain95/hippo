// Hippo proposes less room under Ta veille (edition-screen, dismiss-learns design D8, RG-141): the
// first proposal of the copy, under the tech watch of the edition of Aujourd'hui, answered online.
// On the app's real routes, a real copy and the fake server of « Ta veille »; every topic is
// fictitious.
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { heldProposals } from '@/features/offline/proposals';
import { aChoices, aTopic } from '@/features/news/__fixtures__/builders';
import { writeAnswers } from '@/testing/fakeWrites';
import { inTop, press, settle, textOf, type App, type AppOptions } from '@/testing/renderApp';

import { DAY, inOrder, showEdition, stories, today } from './__fixtures__/edition';

const nb = '\u00a0';
const plain = (text: string) => text.replaceAll(nb, ' ');
const UNSAVED = 'Réglage non enregistré : serveur injoignable. Réessaie avec le réseau.';

const JAVA = { topic_id: 7, name: 'Java et JVM', dismissed: 3 };
const RUST = { topic_id: 9, name: 'Rust', dismissed: 4 };

/** Aujourd'hui on the morning of the edition, these proposals in the copy, both topics followed. */
function showProposals(proposals: (typeof JAVA)[], options: AppOptions = {}): Promise<App> {
  return showEdition([anEdition(DAY, { general: stories(1), tech: stories(2, 'Outil') })], {
    lessProposals: proposals,
    news: (news) => {
      news.choices = aChoices({
        topics: [aTopic(7, 'Java et JVM'), aTopic(9, 'Rust')],
      });
    },
    ...options,
  });
}

const proposal = () => today().queryByTestId('less-proposal');
const proposalTexts = () =>
  within(today().getByTestId('less-proposal'))
    .queryAllByText(/./)
    .map((node) => plain(textOf(node)));
const button = (name: string) =>
  within(today().getByTestId('less-proposal')).getByRole('button', { name });

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('Hippo proposes less room under Ta veille', () => {
  test('A topic is given less room from the edition', async () => {
    const app = await showProposals([JAVA]);

    expect(proposalTexts().slice(0, 2)).toEqual([
      'Moins de place pour « Java et JVM » ?',
      'Tu as écarté 3 de ses événements ces 7 jours.',
    ]);
    expect(inOrder('Ta veille', 'Outil 2', 'Moins de place pour « Java et JVM » ?')).toBe(true);
    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await press(button('Moins'));
    await settle();

    expect(announced.mock.calls.map(([text]) => plain(text))).toContain(
      'Moins de place pour « Java et JVM ».',
    );
    expect(app.news.sent()).toEqual([['PATCH', '/api/news/topics/7', { weight: 'less' }]]);
    expect(proposal()).toBeNull();
    expect(await heldProposals(app.db)).toEqual([]);
  });

  test('A proposal is declined from the edition', async () => {
    const app = await showProposals([JAVA]);

    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await press(button('Non merci'));
    await settle();

    expect(announced.mock.calls.map(([text]) => plain(text))).toContain(
      'Plus de proposition pour « Java et JVM » pendant 30 jours.',
    );
    expect(app.news.sent()).toEqual([['PATCH', '/api/news/topics/7', { decline_less: true }]]);
    expect(proposal()).toBeNull();
  });

  test('A proposal without network stays', async () => {
    const app = await showProposals([JAVA]);
    app.news.answer(writeAnswers.noAnswer());

    await press(button('Moins'));
    await settle();

    expect(proposalTexts()).toContain(UNSAVED);
    expect(proposalTexts()[0]).toBe('Moins de place pour « Java et JVM » ?');
    expect(await heldProposals(app.db)).toEqual([JAVA]);
    // Never queued: nothing is sent later.
    await settle(60_000);
    expect(app.news.sent()).toHaveLength(1);
    expect(await app.marks.all()).toEqual([]);
  });

  test('A previous morning shows no proposal', async () => {
    await showEdition(
      [
        anEdition('2026-12-14', { general: stories(1), tech: stories(1, 'Outil') }),
        anEdition(DAY, { general: stories(1), tech: stories(1, 'Outil') }),
      ],
      { lessProposals: [JAVA], initialUrl: '/editions/2026-12-14' },
    );

    expect(inTop('today').getByText('Outil 1')).toBeVisible();
    expect(inTop('today').queryByTestId('less-proposal')).toBeNull();
  });

  test('Two proposals show one line at a time', async () => {
    await showProposals([RUST, JAVA]);
    expect(today().getAllByTestId('less-proposal')).toHaveLength(1);
    expect(proposalTexts()[0]).toBe('Moins de place pour « Rust » ?');

    await press(button('Non merci'));
    await settle();

    expect(proposalTexts().slice(0, 2)).toEqual([
      'Moins de place pour « Java et JVM » ?',
      'Tu as écarté 3 de ses événements ces 7 jours.',
    ]);
  });

  test('The proposal is usable with VoiceOver', async () => {
    await showProposals([JAVA]);

    const sentence = within(today().getByTestId('less-proposal')).getByLabelText(/^Moins de place/);
    expect(plain(String(sentence.props.accessibilityLabel))).toBe(
      'Moins de place pour « Java et JVM » ? Tu as écarté 3 de ses événements ces 7 jours.',
    );
    expect(sentence.props.accessible).toBe(true);
    expect(
      within(today().getByTestId('less-proposal'))
        .getAllByRole('button')
        .map((node) => node.props.accessibilityLabel ?? textOf(node)),
    ).toEqual(['Moins', 'Non merci']);
  });

  test('a topic no longer followed leaves the proposal', async () => {
    const app = await showProposals([JAVA], {
      news: (news) => {
        news.choices = aChoices({ topics: [] });
      },
    });

    await press(button('Moins'));
    await settle();

    expect(proposal()).toBeNull();
    expect(await heldProposals(app.db)).toEqual([]);
  });
});
