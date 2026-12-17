# Design

Backend: `api/openapi.yaml`, a migration, `internal/store` (`shopping.go`), `internal/httpapi` (`shopping.go`, `body.go`). App: `features/shopping/` (new), `features/offline/`, `features/fiche/templates/RecipeTemplate`, `features/library/shelves/`, two routes.

## Vocabulary

- **Liste de courses**, `shopping_list`: the one list of the user. **Ligne** (`shopping_line`): what one recipe, or the user by hand, asks for. A **row** of the screen adds up the lines of the same key (D4).
- **Rayon du magasin**, `aisle`: where a row is found in a shop. Never « rayon » alone, which is a shelf of the library (RG-131).
- **Changement**, `shopping_change`: one gesture on the list, kept in the queue until the server has it.

## Decisions

### D1. The list is on the server, apart from `/api/sync`

Two tables:

- `shopping_lines`: `seq INTEGER PRIMARY KEY AUTOINCREMENT` (the order of arrival), `id` (ULID given by the app), `user_id`, the recipe of the line (`item_id`, `recipe_title`, `portions`, `factor`, all null for a line typed by hand), `name`, `quantity`, `ticked`; `UNIQUE (user_id, id)`.
- `shopping_change_ids`: `user_id`, `id`, `applied_at`, primary key `(user_id, id)`. Rows older than 30 days go in the transaction that adds new ones.

Notes:

- `item_id` is text without a foreign key: a deleted recipe leaves its lines, its title is copied, and the purge of items must not be blocked. The server does not read the item, so it can answer nothing of another user's.
- `quantity` is the text of the fiche, never the recalculated one: the app reads it again with the factor, so two recipes add up without adding up roundings.
- `factor` is the line's own, not the recipe's: after a reanalysis, a line whose ingredient is no longer in the fiche (D6) keeps its old factor when the recipe is put again with other portions, so its amount does not change.
- A removed line is deleted at once, without tombstone.

As the morning editions, the list does not go through `/api/sync`: it is small, it is answered whole, and it needs neither sequence nor tombstone. A fifth synced table would bring pages, tombstones and a purge to some fifty rows. A list kept on the iPhone only would be lost with the app and unknown to the second iPhone. No ADR: it follows `news-today` D10, and ADR-0035 only covers its four tables.

### D2. Two operations

- `GET /api/shopping-list` answers every line, in order of arrival, `no-store`.
- `POST /api/shopping-list/changes` takes 1 to 100 changes, applies them in their order in one transaction, all or nothing, and answers the whole list, as `GET`.

A change has an `id` (ULID) and exactly one other member:

| Member | Content | Effect |
| --- | --- | --- |
| `put_recipe` | `item_id`, `title`, `portions` (or null), `lines` (1 to 200: `id`, `name`, `quantity` or null, `factor`) | The lines of this recipe become these. An `id` already in the list is updated in place, its tick and its `seq` kept; a new one arrives unticked; the lines of the recipe left out are deleted |
| `add_line` | `id`, `name` | Adds a line typed by hand; an `id` already there changes nothing |
| `tick` | `ids` (1 to 500), `ticked` | Those still there; an unknown `id` is ignored |
| `remove` | `ids` (1 to 500) | Those still there; an unknown `id` is ignored |

**Applied once.** A change whose `id` was already applied is skipped, the others still applied, also when the same `id` comes twice in one request. Without it, an answer lost in a tunnel would send `put_recipe` again two days later and bring back everything the other iPhone bought and removed.

**A tick is never carried by a recipe.** An iPhone that changed the portions without network would erase the ticks made meanwhile on the other one, against ADR-0018 (field by field). Lines whose amount grows are unticked by their own `tick`.

« Retirer les cochés » and « Vider la liste » send the ids the user saw, 500 at a time, so a line the other iPhone added meanwhile stays.

**Refused, `413`**: a body over 1 MiB, as everywhere. **Refused, `400 about:blank`**: what breaks the contract; a change with no member or several; the same line `id` twice in one `put_recipe`; a null or missing member that is not nullable, at any depth. `checkNested` only goes down lists of objects today: it learns to go down an object, without changing what the existing bodies accept. « Exactly one member » (`minProperties` and `maxProperties` 2 in the contract) and the bounds are checked in the code: the generator enforces neither. A `title` and a `name` are never empty, `portions` is 1 or more, `factor` above 0.

Why one operation, not one per gesture: one request sends what a whole trip without network left, and its answer brings back what the other iPhone did.

### D3. The app holds the list and its pending changes

- **Copy**: the next migration, table `shopping_list`, one row at most, the list as answered. No row: never received. Not in `tablesOf`: a full sync leaves it, as the editions. Emptied by `openCopy` for another fingerprint.
- **Queue**: the next entry, table `shopping_changes` (`seq`, `id`, `body`, `written_ms`), written by `queue/ShoppingQueue.ts` alone, emptied by `openQueue` for another fingerprint (RG-90).
- **What is shown**: the held list with the pending changes applied by one pure function, `applyChanges`, the same as the server's. The queue is read first, then the copy, as `capturesToSend`: a change that leaves in between is applied twice, never zero times: the same lines are shown, at worst in another order until the queue is read again. One file of cases (`backend/internal/store/testdata/shopping-changes.json`) is played by the Go tests, through the API, and by the TypeScript tests.
- **Sending**: the replay sends the changes first, before the writes of items, 100 at a time. An accepted request stores the answered list, then deletes the changes sent, by their `seq`. It asks no sync: ticking a line must not sync the library.

| Answer | Effect |
| --- | --- |
| `2xx` | the list stored, the changes sent dropped |
| `401`, no answer, 15 s | stop, everything kept |
| `404` (a NAS not updated yet), `408`, `429`, `5xx`, an unreadable body | kept for the next replay, which goes on with the rest |
| another `4xx` | the changes of this request are sent one by one, the next ones 100 at a time again; the one refused is dropped, and the app says it once, in the alert of the refused writes: « Un changement de la liste de courses n'a pas pu être appliqué. » |

- **Reading**: `GET` after each sync the server answered, be it by an error (a sync up to date or failed, as for the editions; not one without network, nor with a refused token), started before the refresh of the editions and independent of it. An answer asked before the last accepted request is thrown away, checked inside the write of the copy with the engine's `tick()`: it could bring back an older list. The next sync and the background cancel it.

### D4. Adding up

`features/shopping/rows.ts`, pure. Lines of the same **key** make one row: the name in lower case, `œ` written `oe`, accents kept (« pâté », « pâte »), each word without its final s or x except « pâtes », spaces joined; then the family of the unit (weight, volume, the same counted thing, the same spoon however it is written, none). A line without quantity joins the first row of its name. A quantity the app does not read joins only the same text, and is counted, not added: « 2 × une douzaine ».

The total is added on the exact amounts, then rounded as in the fiche (RG-108), except what is bought whole, rounded up with a tolerance of a millionth: a bare number, and a counted thing (« gousses », « boîtes de 400 g »), not a measure (spoon, glass, cup, mug, bowl, ladle, handful, pinch, drop, dash). The detail gives each recipe and its amount, as its fiche shows it, when there are several or when the total differs. A recipe whose quantity is multiplied but could not be recalculated says « Curry, quantité d'origine ». A title over 24 characters is cut after a word, « Curry de pois chiches… »; VoiceOver and the menu of the row have it whole.

Lines left to buy and lines in the basket never share a row: when a second recipe asks for an onion already in the basket, the list shows what is still to buy, not the total. Touching a row ticks or unticks all its lines. The number of the library is the number of rows not ticked.

### D5. Aisles

`features/shopping/aisles.ts`: from the first word of the name on, the longest known group that starts there (« lait de coco », « noix de coco râpée »), else the word (« blanc de poulet »), so that « purée de pommes de terre » is a « purée »; without accents, except where they tell two things apart (« pâté », « pâtes »). « Surgelé » and « congelé » win over the rest. A fruit, a vegetable or a herb that is dried, ground, candied or in a tin goes to « Épicerie » (« thym séché », « petits pois en boîte »). Pastry to unroll, tofu and houmous are with the dairy, where shops keep them; « thon » alone is the tin. Some six hundred words, in French: every fiche is in French (RG-40). Nothing known: « Autres ». No correction by hand: the words are added to the file when daily use shows one missing.

### D6. A recipe and the list

- A recipe **is in the list** when it has a line that is not ticked. Once everything is ticked, it was bought: the button says « Ajouter » again, and adding replaces the old lines by new ones, with new ids, so unticked (RG-109: adding a recipe again replaces its lines).
- The fiche of a recipe in the list opens on its portions (`portions`, else `factor` when it is one the control offers). They are settled once, when the list is read at the opening, whether the recipe is in it or not: from then on only the user changes them, in the fiche or in the sheet saved from it, never the other iPhone. `factor` is that of a line whose ingredient is still in the recipe.
- The sheet of a recipe in the list checks the ingredients that have a line. Each line is taken once: first by the ingredient of the same name and the same text of quantity, then by the next one of the same name, in their order. With « farine » 200 g and 1 c. à soupe, the 200 g bought and removed, the spoon alone is checked.
- A line whose ingredient is no longer in the fiche (a reanalysis) is shown under the others, checked, « Plus dans la recette »: nothing leaves the list without being seen. Its quantity was written for another recipe: it keeps its own factor, multiplied by the portions now over those of the list (or by the two multipliers, without a number), and as it is when one has a number and the other has not.
- A quantity multiplied but not recalculated says so in the sheet, as in the fiche: « Quantité d'origine, non recalculée ».
- Saving sends `put_recipe`, a paired line keeping its `id`; then, when some amounts grow, a `tick` that unticks those lines: more has to be bought. 3 ¾ then 3.9 eggs are four both times: the tick stays; it stays too when the two amounts cannot be compared.
- « Voir la recette » opens the recipe of the row, one entry per recipe when there are several; absent for a recipe the copy no longer holds.

### D7. Screens

Routes: `(tabs)/(today,library)/shopping` (pushed in the tab where the user is) and the sheet `shopping/[id]`. A list never received says so (« Liste pas encore reçue », with the network hint of the other screens) instead of « Rien à acheter », and the library shows no number; a line can still be typed. `syncLineText` is left as it is; the number of changes waiting follows it on the same line (« À jour · 2 changements à envoyer »), so that a tick never moves the rows. A list never received shows the lines typed above « Liste pas encore reçue ». The sheet is at full height, its button over the end of its rows. Rows of 44 points, an animation only where iOS gives one.

## Guarantees

- `user_id` in every query of `shopping.go` (RG-90). The sweep of the API gets both operations; the answer echoes the `item_id` sent, so the sweep sends the user's own.
- No path to the AI: neither `internal/analysis` nor the batch reads the tables, and a test proves it for a private recipe (RG-12).
- Logs: the number of changes and lines, never a name nor a title.
- Lengths: `title` and `name` 500 characters, `quantity` 200; the app cuts before sending, so that a long name never blocks the queue.

## Risks

- **A word in the wrong aisle.** The row is there, elsewhere: an inconvenience, not a loss.
- **A restored backup** brings back its list (RG-98).
- **The number of the migration** is taken from `main` just before the merge.

## Adversarial pass

`architect`, 2026-12-17: five blocking objections (a change sent twice, ticks erased by a recipe, the pairing of ingredients, the strict decoding, the rules to complete), all resolved above.
