// Builders of the rows GET /api/sync answers and of the morning editions, typed by the contract.
// Fictitious data only (the repository is public).
import type { components } from '@/api/schema.gen';

import recipeExample from '../../../../../docs/prompt/schemas/examples/recipe.json';

export type Item = components['schemas']['Item'];
export type Category = components['schemas']['Category'];
export type ContentType = components['schemas']['ContentType'];
export type Tag = components['schemas']['Tag'];
export type Asset = components['schemas']['Asset'];
export type Cover = components['schemas']['Cover'];
export type WebSupplement = components['schemas']['WebSupplement'];
export type NoteRequest = components['schemas']['NoteRequest'];
export type Passage = components['schemas']['Passage'];
export type NoteRequestAnswer = components['schemas']['NoteRequestAnswer'];
export type ComparedFiche = components['schemas']['ComparedFiche'];
export type SyncPage = components['schemas']['SyncPage'];
export type Fiche = components['schemas']['Fiche'];
export type Edition = components['schemas']['Edition'];
export type EditionHead = components['schemas']['EditionHead'];
export type EditionStory = components['schemas']['EditionStory'];
export type ShoppingLine = components['schemas']['ShoppingLine'];
export type Follow = components['schemas']['Follow'];
export type FollowHead = components['schemas']['FollowHead'];
export type FollowStep = components['schemas']['FollowStep'];

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
let itemSequence = 0;

/** A fresh ULID-shaped id: 26 Crockford characters, unique within a test run. */
export function nextItemId(): string {
  itemSequence += 1;
  let n = itemSequence;
  let tail = '';
  for (let i = 0; i < 8; i++) {
    tail = CROCKFORD[n % 32] + tail;
    n = Math.floor(n / 32);
  }
  return `01JB8Z6Q4M1X2Y3Z4A${tail}`;
}

/** The recipe fiche of docs/prompt/schemas/examples. */
export const recipeFiche: Fiche = { ...recipeExample.fiche, template: 'recipe' };

/** A generic fiche whose only text is `text`. */
export function genericFiche(text: string): Fiche {
  return { template: 'generic', summary: text, sections: [], key_points: [] };
}

export function anItem(overrides: Partial<Item> = {}): Item {
  const id = overrides.id ?? nextItemId();
  return {
    id,
    kind: 'link',
    source: 'share',
    title: 'Élément de test',
    given_title: null,
    url: `https://example.com/${id.toLowerCase()}`,
    site_name: 'example.com',
    user_note: null,
    is_private: false,
    link_only: false,
    status: 'analyzed',
    extraction_mode: 'full',
    content_truncated: false,
    reading_minutes: 4,
    content_type: null,
    category_id: null,
    secondary_category_ids: [],
    tag_ids: [],
    content_ok: true,
    content_issue: null,
    language: 'fr',
    freshness: 'timeless',
    model: 'claude-haiku',
    prompt_version: 1,
    schema_version: 1,
    user_edited: [],
    annotations: null,
    is_pinned: false,
    read_status: 'to_read',
    read_progress: 0,
    attempts: 1,
    last_error: null,
    analysis_cost_micro_usd: null,
    reel_sources: null,
    assets: [],
    cover: null,
    related: [],
    web_supplement: null,
    note_left_out: null,
    note_added: null,
    requests: [],
    passages: [],
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    extracted_at: null,
    analyzed_at: null,
    read_at: null,
    read_progress_at: null,
    ...overrides,
  };
}

/** An image of an item: the one captured with it, or the share preview of a post of Reddit (RG-154). */
export function anAsset(id: string, overrides: Partial<Asset> = {}): Asset {
  return {
    id,
    created_at: '2026-11-01T10:00:00Z',
    mime_type: 'image/png',
    width: 800,
    height: 600,
    size_bytes: 5_000,
    ...overrides,
  };
}

/** A cover as the server answers it (RG-147), its size the one of a preview image. */
export function aCover(id: string, overrides: Partial<Cover> = {}): Cover {
  return { id, width: 800, height: 533, ...overrides };
}

/** `item` as a server older than the covers answered it: without the member. */
export function beforeCovers(item: Item): Item {
  const { cover: _, ...older } = item;
  return older as Item;
}

/** What was found on the web about an item (RG-143): by default one sentence, that cites one page. */
export function aWebSupplement(overrides: Partial<WebSupplement> = {}): WebSupplement {
  return {
    searched_at: '2026-12-22T09:00:00Z',
    sentences: [
      {
        text: 'Orane est sous licence MIT.',
        sources: [{ site: 'orane.example', url: 'https://orane.example/licence' }],
      },
    ],
    ...overrides,
  };
}

/** `item` as a server older than the web supplement answered it: without the member. */
export function beforeWebSupplements(item: Item): Item {
  const { web_supplement: _, ...older } = item;
  return older as Item;
}

/** `item` as a server older than the two texts of the capture note answered it: without them. */
export function beforeNoteTexts(item: Item): Item {
  const { note_left_out: _leftOut, note_added: _added, ...older } = item;
  return older as Item;
}

/** `item` as a server older than the requests of a note answered it: without the member. */
export function beforeRequests(item: Item): Item {
  const { requests: _, ...older } = item;
  return older as Item;
}

/** `item` as a server older than the passages of its user answered it: without the member. */
export function beforePassages(item: Item): Item {
  const { passages: _, ...older } = item;
  return older as Item;
}

/** A place of a fiche, as a record of its user names it: its path, and what Hippo wrote there. */
export type HippoWrote = { path: string; text: string; quantity?: string | null };

let passageSequence = 0;

/**
 * What the user of `item` did at a place of its fiche (RG-164): by default the text `text` in place of
 * the one of Hippo, on the analysis the item shows. Each one is made after the one before.
 */
export function aPassage(
  item: Pick<Item, 'analyzed_at'>,
  hippo: HippoWrote,
  text: string | null,
  overrides: Partial<Passage> = {},
): Passage {
  passageSequence += 1;
  return {
    id: `01KDPASSAGE${String(passageSequence).padStart(15, '0')}`,
    change: 'changed',
    analyzed_at: item.analyzed_at ?? '2026-11-20T03:00:00Z',
    path: hippo.path,
    hippo_text: hippo.text,
    hippo_quantity: hippo.quantity ?? null,
    text,
    quantity: null,
    ...overrides,
  };
}

const ANSWERED_AT = '2026-12-26T09:00:00Z';

/** What a request of a note was answered (RG-158): by default nothing found nor compared. */
export function anAnswer(overrides: Partial<NoteRequestAnswer> = {}): NoteRequestAnswer {
  return {
    asked: 'Quelles alternatives à Fictor existent en 2026 ?',
    answered_at: ANSWERED_AT,
    sentences: [],
    compared: [],
    ...overrides,
  };
}

/** What a note asked to search on the web: by default answered by one sentence, that cites one page. */
export function aSearch(overrides: Partial<NoteRequest> = {}): NoteRequest {
  const answer = anAnswer({
    sentences: [
      {
        text: 'Trivio est gratuit.',
        sources: [{ site: 'trivio.example', url: 'https://trivio.example/prix' }],
      },
    ],
  });
  return {
    kind: 'web',
    state: 'answered',
    state_at: ANSWERED_AT,
    asked: answer.asked,
    answer,
    ...overrides,
  };
}

/** What a note asked to compare with « Parlotte »: answered by these fiches. */
export function aComparison(
  compared: ComparedFiche[],
  overrides: Partial<NoteRequest> = {},
): NoteRequest {
  return {
    kind: 'compare',
    state: 'answered',
    state_at: ANSWERED_AT,
    asked: 'Parlotte',
    answer: anAnswer({ asked: 'Parlotte', compared }),
    ...overrides,
  };
}

export function aCategory(id: number, name: string, overrides: Partial<Category> = {}): Category {
  return {
    id,
    name,
    description: null,
    parent_id: null,
    status: 'active',
    proposal_reason: null,
    color: null,
    display_color: '#3A5BC7',
    icon: null,
    display_icon: 'folder',
    position: null,
    item_count: 0,
    created_at: '2026-10-01T08:00:00Z',
    updated_at: '2026-10-01T08:00:00Z',
    ...overrides,
  };
}

export function aContentType(key: string, name: string, overrides: Partial<ContentType> = {}) {
  const type: ContentType = {
    key,
    name,
    description: null,
    status: 'active',
    has_template: true,
    proposal_reason: null,
    item_count: 0,
    ...overrides,
  };
  return type;
}

export function aTag(id: number, name: string, itemCount = 0): Tag {
  return { id, name, item_count: itemCount };
}

/** 24 fictitious starting categories: 6 roots, each with 3 subcategories (ids 1 to 24). */
export function startingCategories(): Category[] {
  const roots = ['Dev', 'Cuisine', 'Voyages', 'Maison', 'Lectures', 'Santé'];
  const categories: Category[] = [];
  roots.forEach((root, r) => {
    const rootId = r * 4 + 1;
    categories.push(aCategory(rootId, root));
    for (let s = 1; s <= 3; s++) {
      categories.push(aCategory(rootId + s, `${root} ${s}`, { parent_id: rootId }));
    }
  });
  return categories;
}

/** The 7 fictitious starting content types. */
export function startingContentTypes(): ContentType[] {
  return [
    aContentType('tech_article', 'Article technique'),
    aContentType('tutorial', 'Tutoriel'),
    aContentType('tip', 'Astuce'),
    aContentType('recipe', 'Recette'),
    aContentType('place', 'Lieu'),
    aContentType('resource', 'Ressource'),
    aContentType('note', 'Note'),
  ];
}

export type PageContent = {
  items?: Item[];
  categories?: Category[];
  contentTypes?: ContentType[];
  tags?: Tag[];
  deletedItems?: string[];
  deletedCategories?: number[];
  deletedContentTypes?: string[];
  deletedTags?: number[];
  /** The page's `last_review_at`; null when absent from the content. */
  lastReviewAt?: string | null;
  /** The page has no `last_review_at` member, as an older server answers. */
  withoutReviewDate?: boolean;
};

const DELETED_AT = '2026-12-01T09:00:00Z';

function page(content: PageContent, nextCursor: string | null, token: string | null): SyncPage {
  const built: SyncPage = {
    items: content.items ?? [],
    categories: content.categories ?? [],
    content_types: content.contentTypes ?? [],
    tags: content.tags ?? [],
    deleted: {
      items: (content.deletedItems ?? []).map((id) => ({ id, deleted_at: DELETED_AT })),
      categories: (content.deletedCategories ?? []).map((id) => ({ id, deleted_at: DELETED_AT })),
      content_types: (content.deletedContentTypes ?? []).map((id) => ({
        id,
        deleted_at: DELETED_AT,
      })),
      tags: (content.deletedTags ?? []).map((id) => ({ id, deleted_at: DELETED_AT })),
    },
    next_cursor: nextCursor,
    sync_token: token,
    last_review_at: content.lastReviewAt ?? null,
  };
  if (content.withoutReviewDate) {
    // An older server: the member itself is missing, which the contract's type cannot say.
    delete (built as Partial<SyncPage>).last_review_at;
  }
  return built;
}

/** A page followed by another one, reached with `cursor`. */
export function middlePage(content: PageContent, cursor: string): SyncPage {
  return page(content, cursor, null);
}

/** The last page of a sync, which carries the token to send next time. */
export function lastPage(content: PageContent, token: string): SyncPage {
  return page(content, null, token);
}

/** An event of two sentences, told by two articles of fictitious media. */
export function anEditionStory(overrides: Partial<EditionStory> = {}): EditionStory {
  return {
    id: 1,
    title: 'Arvenel : le budget adopté après trois semaines',
    importance: 'notable',
    topic: null,
    follow: null,
    sentences: [
      { text: "Le conseil d'Arvenel a voté le budget.", kind: 'fact', sources: [1, 2] },
      { text: 'Le vote a duré trois semaines.', kind: 'fact', sources: [2] },
    ],
    articles: [
      {
        media: 'Octet',
        title: 'Arvenel vote son budget',
        url: 'https://octet.example/budget',
        link_only: false,
      },
      {
        media: 'La Dune',
        title: 'Un budget, enfin',
        url: 'https://ladune.example/arvenel',
        link_only: false,
      },
    ],
    ...overrides,
  };
}

/** The edition of `date` (YYYY-MM-DD), not read, made at 04:10 UTC; its only title holds its day. */
export function anEdition(date: Edition['date'], overrides: Partial<Edition> = {}): Edition {
  const edition: Edition = {
    date,
    made_at: `${date}T04:10:00Z`,
    read_at: null,
    story_states: [],
    sources_failed: false,
    reading_minutes: 1,
    followed: [],
    followed_quiet: 0,
    general: [anEditionStory({ title: titleOfDay(date) })],
    tech: [],
    general_close: [],
    tech_close: [],
    ...overrides,
  };
  const named = withOwnIds(edition);
  return { ...named, story_states: overrides.story_states ?? statesOf(named) };
}

/**
 * Each event of an edition with an `id` of its own, as the server numbers them: an id given twice
 * (every `anEditionStory` has 1) is replaced by the next free one, in the order of the edition; an
 * event without id (a server older than the marks) keeps none. The same edition built twice has the
 * same ids.
 */
function withOwnIds(edition: Edition): Edition {
  // A test may leave `followed` out, as a server older than the follows.
  const followed: EditionStory[] | undefined = edition.followed;
  const all = [...(followed ?? []), ...edition.general, ...edition.tech];
  const ids = all.flatMap((story: EditionStory | null) =>
    typeof story?.id === 'number' ? [story.id] : [],
  );
  let next = Math.max(0, ...ids) + 1;
  const seen = new Set<number>();
  const own = (stories: EditionStory[]) =>
    stories.map((story: EditionStory | null) => {
      if (story === null || typeof story.id !== 'number') {
        return story;
      }
      if (!seen.has(story.id)) {
        seen.add(story.id);
        return story;
      }
      seen.add(next);
      return { ...story, id: next++ };
    }) as EditionStory[];
  return {
    ...edition,
    ...(followed === undefined ? {} : { followed: own(followed) }),
    general: own(edition.general),
    tech: own(edition.tech),
  };
}

/**
 * The states the server answers of `edition`: every event unread until the edition is finished. A
 * malformed event (a test's `null`) has none.
 */
function statesOf({ followed, general, tech, read_at }: Edition): Edition['story_states'] {
  return [...followed, ...general, ...tech].flatMap((story: EditionStory | null) =>
    story ? [{ id: story.id, read: read_at !== null, dismissed: false }] : [],
  );
}

/** The title of the one event of `anEdition(date)`. */
export const titleOfDay = (date: Edition['date']) => `Arvenel au matin du ${date}`;

/** What the list answers of an edition. */
export function headOf({ date, made_at, read_at, story_states }: Edition): EditionHead {
  return { date, made_at, read_at, story_states };
}

/** A line of the shopping list typed by hand, not ticked. */
export function aShoppingLine(name: string, overrides: Partial<ShoppingLine> = {}): ShoppingLine {
  return {
    id: nextItemId(),
    name,
    quantity: null,
    ticked: false,
    item_id: null,
    recipe_title: null,
    portions: null,
    factor: null,
    ...overrides,
  };
}

/** A step of a thread: the event of `date`, of one fact told by « Octet ». */
export function aFollowStep(date: string, overrides: Partial<FollowStep> = {}): FollowStep {
  const { sentences, articles } = anEditionStory();
  return { date, title: `Lorme au matin du ${date}`, sentences, articles, ...overrides };
}

/**
 * A followed event, active, of these steps (the latest first), its origin the first general event
 * of the edition of its last step; one step of `2026-12-16` without any.
 */
export function aFollow(overrides: Partial<Follow> = {}): Follow {
  const thread = overrides.thread ?? [aFollowStep('2026-12-16')];
  const first = thread.at(-1)?.date ?? '2026-12-16';
  return {
    id: nextItemId(),
    title: thread[0]?.title ?? 'Lorme',
    started_on: first,
    last_step_on: thread[0]?.date ?? first,
    steps: thread.length,
    quiet_mornings: 0,
    stopped_at: null,
    stopped_by: null,
    origin: { date: first, made_at: `${first}T04:10:00Z`, section: 'general', position: 1 },
    thread,
    ...overrides,
  };
}

/** What the list answers of a followed event. */
export function followHeadOf({ thread: _, ...head }: Follow): FollowHead {
  return head;
}
