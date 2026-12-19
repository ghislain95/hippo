## Why

« Pas pour moi » (RG-133, change `edition-redesign`) is a mask: the next mornings bring back the same affair and the same kind of subject, and Ghislain dismisses them again. He wants what he dismisses to weigh on the next editions, without anything becoming irreversible, and to set himself how much room each followed topic takes. Option B of question Q3 of the `edition-redesign` framing, set aside then, accepted on 19 December 2026.

## What Changes

- **A dismissal weighs for 7 days** (RG-133 rewritten). The edition of a day receives, in a new field `dismissed` of both sortings, the events dismissed in the editions of the 7 days before it, counted in Paris days, still dismissed and not followed, 40 at most, newest first. A dismissal or a putting back counts from the edition started after it reached the server. In the general news, the next step of a dismissed event is set aside unless it is judged important or major; in Ta veille, neither its next step nor an event close to it for the same topic enters. An event with nothing that may reach the AI does not weigh; a morning without the AI, no dismissal weighs.
- **What goes to the AI** (RG-121): the title the AI wrote for the dismissed event; without that title, 3 at most of the titles of its articles that were not link-only that morning and whose site still lets the AI read them (RG-112, RG-129). Nothing of an item (RG-12). A followed event never weighs (RG-128). The weight of a topic is never sent.
- **The sort prompt goes to version 3**: `dismissed` in the request, an object `dismissed_like` (`id`, `how`: `continues` or `close`) on the events of the answer, and up to 3 events a topic instead of 2. Both sort schemas change. The paid trial (`make try-edition`, new `-dismiss N`) runs before shipping; the trials ceiling goes from 0.50 $ to 0.70 $ (Ghislain, 19 December 2026, Q4).
- **Close to a dismissal** (RG-140, new): the events the AI set aside as `dismissed_like`, and that the code accepts, are kept with the edition and shown under a line at the bottom of their section, « N proches de ce que tu as écarté · Voir »: the titles, media and links of their articles, no AI text, and the title of the dismissed event they resemble, which can be put back from there while its edition is on the iPhone. They take none of the 10 places nor of the 6 minutes, have no action but their links, and their articles are given: they do not come back (RG-114), even if the dismissal is put back.
- **The weight of a topic** (RG-141, new): Plus, Normal or Moins on each followed topic, chosen on the topic's page; 3, 2 or 1 place in Ta veille, still 10 in all (RG-118, RG-129). Applied by the code, never sent to the AI. Forgotten with the topic's words when it is no longer followed (RG-126).
- **Hippo proposes, the user decides** (RG-141): after 3 dismissed events of one topic in 7 days, for a topic not at Moins, a line under Ta veille proposes « Moins de place pour « <thème> » ? » with « Moins » and « Non merci »; « Non merci » silences it for that topic for 30 days. Hippo never changes a weight.
- **The dismissed events of the last 7 days** are listed on the Ta veille page, each with « Remettre », from the editions the iPhone holds, offline too.
- **The toast of a dismissal** says that the next editions take it into account (« Écartée. Les prochaines éditions en tiendront compte. »), and only « Écartée. » when the event cannot weigh (followed, or nothing of it may reach the AI).

## Settled by the adversarial pass

Objections of `architect` (19 December 2026), all resolved technically; `docs/metier.md` completed by the coordinator on the same day for those that needed a rule's words. The detail is in `design.md`.

- **B1**: the mark is on the event, not on a set-aside article: `dismissed_like` `{id, how}` on `events`, so that a close event keeps its articles together, and the code checks the important/major exception and the same topic.
- **B2**: the topic of an event gets a stable identity, `edition_stories.topic_id`; the key `theme-N` of a created topic changes when another one is forgotten.
- **I1**: the close events live in `edition_close_stories` and `edition_close_articles`, apart from the events of the edition; their pages count as given.
- **I2**: the prompt and the contract no longer say « 2 for each topic »; RG-129 says « the places of a topic ».
- **I3**: the choice between the AI's title and the articles' titles depends on the title, not on the sentences.
- **I4**: « followed » means the origin or a next step of an active follow, read in one query; a next step wins over `dismissed_like`.
- **I5**: Paris days; the edition of day E weighs the editions of E-7 to E-1; the dismissals read when the try starts.
- **I6**: two toasts.
- **I7**: no route for the dismissed events (the iPhone's copy holds them); the proposals in the list of the editions; « Moins » and « Non merci » through `updateTopic`; a close event carries the day, the making and the id of its dismissed event.
- **I8**: the requirement « A dismissal changes nothing of the next editions » is removed; `offline-cache` and `edition-screen` are touched.
- **C1**: the next step of any dismissed event is set aside in both sections (but important or major in the general news); « close » only for a dismissed event of Ta veille whose topic is still followed, same topic (Ghislain, Q1 B).
- **C2**: the proposal counts the dismissed events of Ta veille of that topic, still dismissed and not followed; one put back does not count.

## Capabilities

### New Capabilities

None: every behaviour belongs to an existing capability.

### Modified Capabilities

- `news-writing`: the sort request carries `dismissed`; the answer's `dismissed_like` and its checks; the places of a topic from its weight; the prompt version 3; nothing of an item, of a link-only article nor of the weight sent.
- `news-edition`: the close events kept with the edition and their pages given; deleted with it.
- `edition-reading`: the close events of each section in an edition; the proposals of less room in the list; the removal of « A dismissal changes nothing of the next editions ».
- `news-choices`: the weight of a followed topic and the refusal of a proposal, read and written through the API.
- `news-choices-screen`: the weight on a topic's page; the dismissed events of the last 7 days on the Ta veille page.
- `edition-screen`: the « proches de ce que tu as écarté » line of a section, and the proposal line under Ta veille.
- `edition-gestures`: the two toasts of « Pas pour moi ».
- `offline-cache`: the copy holds the proposals of less room, and the close events with their edition.

## Impact

- **Story**: E8-08 (`docs/backlog.md`), epic E8.
- **Rules**: RG-133 (rewritten), RG-118, RG-121, RG-126, RG-129 (completed), RG-140 and RG-141 (new), all decided with Ghislain on 19 December 2026; also RG-12, RG-81, RG-90, RG-102, RG-112, RG-114, RG-116, RG-117, RG-124, RG-128.
- **ADR**: ADR-0009 (the AI proposes, the user decides: the weight is only proposed), ADR-0021 (budget checked before each send), ADR-0022 (`user_id` in every query), ADR-0027 (fictional data in tests), ADR-0035 (integer ids for server rows), ADR-0043 (Haiku 5.5). No ADR is challenged.
- **AI cost**: no new call. `dismissed` is capped at 40 events, 3 titles each and 6,000 bytes, about 1,500 tokens, in each of the two sortings a day: at most 0.0003 $ a morning, under 0.01 $ a month, within the 1.50 $ of the editions (RG-121). The request keeps its 180,000-byte limit, so the highest cost of a call checked before it leaves does not change; on a full morning, `dismissed` takes its bytes from the articles sent. Prompt version 3 adds some 1,500 bytes to the fixed part, still under 8,000. The trials: 0.35 $ at most for this change, under the 0.70 $ ceiling of all the trials.
- **Private items**: none sent; a dismissed event is an edition story, never an item, and the path reads no item. Tests prove that no title of a link-only article, of an article whose site refuses the AI that morning, of a followed event, nor any weight, is sent.
- **Persisted data**: one migration (number taken from `main` just before the merge): `edition_stories.topic_id` (filled for the topics of the catalogue of the editions already kept), `topics.weight` and `topics.less_declined_at`, tables `edition_close_stories` and `edition_close_articles`, deleted with their edition after 30 days (RG-114). No date of dismissal is kept: the 7 days count from the day of the event's edition.
- **API contract** (0.20.0, `api/openapi.yaml` first): `NewsTopic.weight`; `TopicPatch.weight` and `decline_less`; `EditionList.less_proposals`; `Edition.general_close` and `Edition.tech_close` with `EditionCloseStory`; the description of `Edition.tech` (places by weight). No new route.
- **Prompt and schemas**: `docs/prompt/edition/sort-prompt.md` version 3, `sort-general.schema.json` and `sort-tech.schema.json` (`dismissed_like` on events), `docs/prompt/edition/README.md`. The writing prompt is unchanged. Covered by the paid trial with `-dismiss N` (design D12).
- **App**: the topic's page (weight), the Ta veille page (dismissed events), the edition's sections (close line, proposal line), the toast; the copy (version bumped for the proposals). French texts.
- **User QA**: yes (Ghislain judges in daily use; no checklist).

## Non-goals

- The « À lire » block of Aujourd'hui (RG-100) does not learn from dismissals or weights: noted in the backlog as an idea (Ghislain, 19 December 2026, Q7).
- No weight for the general news, which have no topics: importance stays about people (RG-117).
- No automatic change of a weight or of a topic's words.
- No learning from « Garder » or « Suivre ».
- No change to the writing prompt nor to what an event's screen shows.
- No action on a close event but opening its links; putting back a dismissal does not bring its close events back.

## Open questions

None: Q1 to Q7 settled with Ghislain on 19 December 2026 (Q1 B, Q2 7 days, Q3 the line, Q4 ceiling 0.70 $, Q5 three levels, Q6 Hippo proposes, Q7 not now); the objections of the adversarial pass settled above.
