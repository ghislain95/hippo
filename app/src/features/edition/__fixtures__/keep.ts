// Helpers of the scenarios of keeping a news item (news-keep): events whose media accept the AI or
// refuse it, and a server that keeps what it is sent. Fictitious media only.
import { act } from 'expo-router/testing-library';

import {
  anEdition,
  anItem,
  lastPage,
  type EditionStory,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';
import { settle, type App, type AppOptions } from '@/testing/renderApp';

import { aStory, showEdition, top } from './edition';

type Article = EditionStory['articles'][number];

/** The article of a medium that accepts the AI, at `https://<medium>.example.com/a`. */
export function accepts(media: string): Article {
  const host = media.toLowerCase().replaceAll(' ', '');
  return {
    media,
    title: `Titre de ${media}`,
    url: `https://${host}.example.com/a`,
    link_only: false,
  };
}

/** The same of a medium that refuses it. */
export const refuses = (media: string): Article => ({ ...accepts(media), link_only: true });

export const OCTET = 'https://octet.example.com/a';

/** « Arvenel », told by these articles and by sentences of these sources; the first one by default. */
export const arvenel = (articles: Article[], ...sources: number[][]): EditionStory =>
  aStory('Arvenel', {
    articles,
    sentences: (sources.length === 0 ? [[1]] : sources).map((cited, i) => ({
      text: `Phrase ${i + 1}.`,
      kind: 'fact',
      sources: cited,
    })),
  });

/** An item kept from an edition, waiting for the night. */
export const aKeptItem = (overrides: Partial<Item> = {}): Item =>
  anItem({
    title: 'Titre de Octet',
    source: 'rss',
    url: OCTET,
    status: 'queued',
    content_ok: null,
    ...overrides,
  });

/** The NAS as these scenarios need it: it makes an item of a capture, answers it and deletes it. */
export class NewsServer {
  items: Item[];
  private readonly deleted: string[] = [];
  /** Out of reach from the launch on, until `up`. */
  private readonly down: boolean;

  constructor({ items = [], down = false }: { items?: Item[]; down?: boolean } = {}) {
    this.items = items;
    this.down = down;
  }

  options(): AppOptions {
    return {
      content: { items: [...this.items] },
      server: (server) => {
        server.fallback = this.down ? () => answers.noAnswer() : this.page;
      },
      writes: (writes) => {
        writes.networkOff = this.down;
        writes.fallback = () => this.answer(writes.requests.at(-1));
      },
    };
  }

  private readonly page = () =>
    answers.page(lastPage({ items: [...this.items], deletedItems: [...this.deleted] }, 'T'));

  private answer(request: SeenWrite | undefined): WriteAnswer {
    const { method, path, body } = request ?? { method: '', path: '', body: null };
    if (method === 'POST' && path === '/api/items') {
      const { url, source } = body as { url: string; source: Item['source'] };
      const item = aKeptItem({ url, source });
      this.items.push(item);
      return writeAnswers.created(item);
    }
    const item = this.items.find(({ id }) => path === `/api/items/${id}`);
    if (!path.startsWith('/api/items/')) {
      return writeAnswers.ok({});
    }
    if (item === undefined) {
      return writeAnswers.problem(404);
    }
    if (method === 'DELETE') {
      this.items = this.items.filter(({ id }) => id !== item.id);
      this.deleted.push(item.id);
      return writeAnswers.noContent();
    }
    return writeAnswers.ok(item);
  }

  /** The network is back: a sync succeeds, then what waited is sent. */
  async up(app: App): Promise<void> {
    app.writes.networkOff = false;
    app.server.fallback = this.page;
    await sync(app);
  }

  /** The network is gone; the app only knows it at its next request. */
  leave(app: App): void {
    app.writes.networkOff = true;
    app.server.fallback = () => answers.noAnswer();
  }
}

export async function sync(app: App): Promise<void> {
  await act(() => app.engine.sync());
  await settle();
}

/** The edition of the day, of these events, on that server. */
export const showNews = (
  server: NewsServer,
  general: EditionStory[],
  options: AppOptions = {},
): Promise<App> =>
  showEdition([anEdition('2026-12-16', { general })], { ...server.options(), ...options });

/** A control of the bottom of an event: « Garder », « Annuler »… */
export const control = (name: string) =>
  top().getByRole('button', { name: new RegExp(`^${name}, `) });
export const controls = (name: string) =>
  top().queryAllByRole('button', { name: new RegExp(`^${name}, `) });
export const offers = (name: string) => controls(name).length > 0;

/** Two presses in a row, before the app has drawn anything, as a finger does. */
export async function pressTwice(element: ReturnType<typeof control>): Promise<void> {
  const event = { stopPropagation: () => undefined, nativeEvent: {} };
  await act(async () => {
    element.props.onClick(event);
    element.props.onClick(event);
  });
  await settle();
  await settle();
}

/** Whether this text is drawn, once or more. */
export const says = (text: string | RegExp) => top().queryAllByText(text).length > 0;

/** The captures the server received. */
export const captured = (app: App) =>
  app.writes.requests.filter((r) => r.method === 'POST' && r.path === '/api/items');
export const deletions = (app: App) =>
  app.writes.requests.filter((r) => r.method === 'DELETE').map((r) => r.path);

export const KEPT = 'Gardée';
export const NIGHT = 'Octet · fiche la nuit prochaine';
export const HERE = 'Sur cet iPhone. Partira au retour du réseau.';
