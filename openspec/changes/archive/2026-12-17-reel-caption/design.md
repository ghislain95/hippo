# Design

No migration, no API contract change (`api/openapi.yaml` untouched), no fiche schema change, no dependency, no app change. The prompt goes to version 10 and one description of the envelope changes (D8).

**Packages touched**: `internal/capture` (recognising the address, normalisation), `internal/extraction` (worker, child, reader, `og:description`), `internal/analysis/factcheck` (numbered emoji), `docs/prompt/` with its generated copies and the golden file of the wire schema, `backend/testdata/eval/`. `graphify affected "Normalize"`: besides the capture, the news (`news/collect.go`) and the check of links (`factcheck/links.go`) use it (D2).

## What the trial says of the page

Fourteen saved answers of `https://www.instagram.com/reel/<id>/embed/captioned/`, read for their shape only; nothing of them is in the repository.

- `"contextJSON"` stands once in each page, at about byte 215 000 of 240 000, in a script. Its value is a JSON **string** of 18 to 26 KB that holds another JSON document.
- In it, `gql_data.shortcode_media` has `shortcode` (the id asked, 14 of 14), `edge_media_to_caption.edges[0].node.text` (the caption, `\n` for its line breaks), `video_duration` (a number of seconds, 20.7 to 124.01), `video_url` (12 of 14), and the owner. `context.copyright_blocked` is true for the two without video.
- Captions: 40 to 1 427 characters, up to 35 line breaks and 25 hashtags. First line: 34 to 167 characters.
- The same caption also stands in the HTML, in a block of class `Caption`, mixed with the user name and a link to the comments.

## Decisions

### D1. The address: recognised by one function, rebuilt, never copied

`internal/capture` gets a pure function, used by the normalisation and by the extraction:

```go
// InstagramPost names a reel ("reel") or a post ("p") of Instagram by its id.
type InstagramPost struct{ Kind, ID string }

func InstagramPostOf(host, path string) (InstagramPost, bool)
```

- **Hosts**: `instagram.com`, `www.instagram.com`, `m.instagram.com`, in any case, a final dot ignored, port ignored.
- **Paths**: `/reel/<id>`, `/reels/<id>`, `/p/<id>`, alone or after one user name (letters, digits, `.`, `_`, 30 at most). What follows the id is ignored. `reels` gives the kind `reel`.
- **`share` is never a user name.** Instagram also gives `/share/reel/<token>` addresses; the token is not the id, and would pass for one. They are read as a web page, as today.
- **Id**: 10 to 40 characters among `A-Z a-z 0-9 - _`. All fourteen have 11. The lower bound keeps `/reels/audio/…` out; the upper one takes the longer ids of private accounts (unverified).
- **Built addresses**: `https://www.instagram.com/<kind>/<id>/embed/captioned/` and, for the fallback, `https://www.instagram.com/<kind>/<id>/`. Neither the query, the user name nor the user info of the captured URL leaves the NAS.

`extraction` imports `capture` for this function. `capture` still knows nothing of `extraction`: no cycle, and no `depguard` rule forbids it.

*Set aside*: one copy of the function in each package (they would drift apart, and an item would be one reel for one and not for the other); following the redirect of `/share/` (not needed by any of the fourteen links); asking `/reel/` for a post too (unverified, as `/p/` is, and less natural).

### D2. The normalised URL loses its whole query (RG-05)

`Normalize` drops the query when D1 recognises the address. The path is not touched: `/reel/<id>` and `/reels/<id>` stay two keys.

- **Items already saved keep their key.** No migration. A reel saved with `?abcd=x1` and shared again makes a second item, with its whole caption this time: the first one cannot get it (RG-63). A reel saved without any query, or with `igsh` only, is found as today.
- **The duplicate rule itself (RG-04) does not change**: same key, same item, note appended.
- The news and the check of links only gain from it: a fiche that cites its own reel without the query keeps its link (RG-37).

*Set aside*: rewriting the saved keys (a migration on real data, which must also choose between two items of the same reel, for a handful of them); one key for every form of address (the key would no longer be the URL cleaned, and no link of the trial needs it); adding the ten names seen to the list (the eleventh comes with the next share).

### D3. Reading the page

A reader `readInstagram(body, id, link)` in the child process, beside `readYouTube`, with its memory, time and output bounds (48 MiB, 10 s, 2 MiB).

1. Look for `"contextJSON"`, then `:` and a JSON string, spaces tolerated. Three occurrences at most are tried.
2. Decode the string with `json.Decoder`, which reads one value and leaves the rest of the script, then the document it holds. Nesting is bounded by the library: `maxNestingDepth = 10000`, Go 1.27.3, `encoding/json/scanner.go:148`.
3. Every field is a `json.RawMessage` decoded on its own, as `videoDetails` is: a field of another type counts as absent.
4. `shortcode` must be the id asked. Otherwise the next occurrence is tried.
5. The caption is the text of the first edge, through `cleanDescription`: valid UTF-8, line breaks kept, control characters removed, ends trimmed. Empty: no caption.

**Two fields are taken**: the caption and `video_duration`. The duration is used now: RG-25 makes the duration of a video its reading time. A number above 0 and up to `maxVideoSeconds`, in minutes rounded up; else the reading time of the caption.

**Memory measured on 2026-12-17** (task 3.3; `BenchmarkReadInstagramInChild`, darwin/arm64, fictional pages of 1.9 MiB, highest memory held by the child over 10 to 20 readings, for a limit of 48 MiB and an alarm at 24):

| Page | Held | Time |
| --- | --- | --- |
| Real shape, caption of about 1 100 characters | 10.4 MiB | 8 ms |
| Caption of quotes (escaped twice) that fills the page | 17.6 MiB | 38 ms |
| Caption of accented letters (escaped twice) that fills the page | 19.7 MiB | 40 ms |
| Beyond the task: caption of plain ASCII that fills the page | **34.5 MiB** | 34 ms |

The two pages of the task stay under half of the limit. The plain one does not: nothing is escaped, so the same page holds 1.9 million characters, and the cut to 120 000 (`cutAtWord`) turns them all into runes. It is what an article of 2 MB already costs (34.5 MB), no real caption comes near it (1 427 characters at most in the trial), and beyond 48 MiB the child stops and the reel falls back (`too_large`).

*Set aside*: the HTML block as a second source (a second parser for a case never seen; if the first real post shows a page without `contextJSON` but with this block, it is the way, and this design is updated); the JSON inside another JSON, escaped once more (never seen); Instagram's `oembed` (asks for an access token, unverified).

### D4. What E7-04 finds ready

Nothing is stored for it, and nothing is to be redone:

- `video_url`, `copyright_blocked` and the sound flag stand in the same object. E7-04 adds its fields to the same struct and to the answer of the child.
- The address of the video is signed and probably expires (unverified): keeping it today would keep a dead link. E7-04 asks the embed page again when it needs the video, with the function of D1 on the item's `url`. The reels saved until then can be completed the same way, once RG-63 allows it: that is its decision to bring to Ghislain.

### D5. The worker

`extract` gains one branch, after the attempt row is written and before the page is fetched:

- The embed page is fetched with `modeHTML` and 2/3 of the 15 s. The answer must be 2xx, HTML, 2 MB at most, from a final host that is Instagram's.
- **Caption read**: the item is written `full`, reason `ok`.
- **Network outage, stop, reader unavailable**: as for a video. The page is not asked.
- **Anything else**: the ordinary path of `extract` goes on, on the rebuilt address of the page, with 1/3 of the 15 s. Its classes, title and content are those of any page.
- `downloadHost` answers `www.instagram.com` for every form. An attempt that never finished is not fetched again, as today.

The page has 5 s instead of 15: a slow page loses its metadata only when the embed page has failed too. *Set aside*: giving the page what the first request left of the 15 s (better by a few seconds in a rare case, harder to test); both requests at once (two requests for each reel instead of one).

**When the caption is empty**, the page is asked too: one path for every failure, and its title names the author. The item is then `fallback` and the AI judges it poor.

### D6. The log

One line per item, as today, with `format` `instagram`. `reason` and `http_status` are those of the answer kept. When the caption was not read, two more members: `embed_reason` and `embed_status`. `embed_reason` takes the known classes (`timeout`, `status`, `too_large`, `not_html`, `blocked`, `unreachable`, `reading_failed`) and one new, `no_caption`: the page answered without a usable caption of that reel, or from elsewhere than Instagram. A run of `no_caption` means that Instagram changed its page. Never the address, the id nor the user name.

### D7. Title, site, image, text

- **Title**: the first line that holds a letter or a digit, cleaned, cut at 80 characters with « … », by the function that already titles a note (`capture.NoteTitle`). No such line: the provisional title stays. It goes to the AI as `titre_original`.
- **Site**: `Instagram`. The author is not taken: nobody asked for it, and it is in the same object if it is wanted.
- **Image**: none. No link has one today, and the cover belongs to E7-04.
- **Hashtags and emojis stay in the text.** The extracted content is kept as written, so that a better prompt can use it (RG-63). The search finds a reel by its hashtag. The prompt leaves them out of the fiche.
- **Length**: RG-24, 120 000 characters, by the same `truncate`.
- **`og:description`** of any page: each line cleaned as today, line breaks kept, one empty line in a row at most. Not `cleanDescription`: a description written on several indented lines of HTML would keep its indentation.

### D8. Prompt version 10

Step 7 becomes:

```text
7. CONTENU PAUVRE. Si le contenu est trop pauvre pour une vraie fiche (paywall,
   page vide, simple présentation d'une vidéo), mets content_ok à false, explique
   ce qui manque dans content_issue, et rédige seulement ce que tu sais.
   Le contenu d'un reel ou d'une publication Instagram est sa légende : tu ne vois
   ni les images, ni la voix. Juge-la sur ce qu'elle donne, pas sur sa longueur :
   - elle donne tout ce qu'elle annonce (l'astuce et comment faire, la recette avec
     ses ingrédients ET ses étapes) : content_ok vaut true ;
   - elle n'en donne qu'une partie, ou rien, même sans le dire (souvent, elle
     renvoie à la vidéo, à un commentaire, à un message ou à un lien) : content_ok
     vaut false. Garde TOUT ce qu'elle donne, et dis dans content_issue, en une
     phrase courte, ce qui manque et où le trouver ;
   - elle annonce sans rien donner, même si elle nomme un outil ou un lieu :
     content_ok vaut false. Choisis le type existant le plus proche, tip à défaut :
     jamais note, jamais un nouveau type.
   Si la fiche exige des étapes que la légende ne donne pas, écris une seule étape :
   « Étapes absentes de la légende. » Si la légende ne nomme aucun ingrédient, ne
   choisis pas recipe. Laisse de côté les hashtags et les appels à s'abonner, à
   commenter ou à enregistrer.
```

Two other lines follow from it:

- Sections libres: « Liste vide si rien ne manque : c'est normal pour une astuce, une note ou une recette simple, et toujours le cas d'un contenu pauvre, **sauf une légende qui donne un fait sans autre place**. » Without it, « Garde TOUT » and « toujours vide » contradict each other.
- Seconde passe, what to leave aside: « …articles liés, publicité, **hashtags, appels à s'abonner** ».

Envelope, description of `content_ok`: « false si le contenu fourni est trop pauvre pour une vraie fiche (paywall, page vide, simple présentation d'une vidéo), ou si une légende ne donne pas tout ce qu'elle annonce. » Its version does not change: no member does.

**After the first paid run** (`2026-12-17-prompt-v10.md`, 87 plays, 0.1379 $): cases 30 and 31 are right in their six plays, and case 32 ended twice without a fiche. Its `content_issue` had 210 to 232 characters for the 200 allowed, so the whole answer was rejected, and it proposed a new type (`social_post`, `video`) in four answers of five. Eight of the fourteen reels of the trial are such teasers. So `content_issue` may have 300 characters (nothing else in the code, the base nor the contract bounds it), the prompt asks for a short sentence, and a caption that gives nothing takes the closest type, `tip` by default, as case 14 already gets in its three plays. Not `note`: it is « Note perso », an idea of Ghislain. *Set aside*: cutting a long explanation in `Repair` (RG-35 never cuts a text).

- **The single step.** `recipe` and `tutorial` need at least one step. A recipe with its ingredients only would push the AI to invent one, or to have its answer rejected (RG-35). One true sentence fits the schema and reads well in the app. *Set aside*: allowing no step (a fiche schema, so the API contract, the app and the export, for a gap that E7-04 fills); a `tip` instead (the recipe would leave « Recettes »).
- **A teaser** gives a fiche of a few lines: what it is about, and where the rest is. It stays findable.
- **« Simple présentation d'une vidéo »** replaces « simple légende de vidéo », so that a YouTube description is judged as before. No case of the eval set covers it.
- **Second pass (RG-39)**: a full caption gets one like any page. A partial one gets none, since its content is poor: a quantity lost there stays lost until a reanalysis. Captions are short, and case 31 watches it. *Set aside*: opening the second pass to partial captions (amends RG-39 for a step that E7-04 replaces).

### D9. A numbered emoji is a rank

`1️⃣` is a digit followed by U+20E3. The check of a fiche takes the digit for a fact, when it already leaves aside the rank of a list item. One caption of the trial has eight of them, hence a paid second pass for nothing. `counts` refuses a digit followed by U+20E3, with or without U+FE0F between, when it stands before any word of its line, alone or by two: « 2️⃣0️⃣0️⃣ g » and « pour 4️⃣ personnes » are quantities. A quantity of one or two emojis that opens a line (« 3️⃣ œufs ») is still taken for a rank: accepted (review before the paid run). Hashtags need nothing: none of the fourteen captions has one that counts as a fact. Two captions have a user name that does; they are teasers, so never checked, and the rule stays small.

### D10. The cases, written before any run

In `backend/testdata/eval/`, on the former starting tree like the others. Every name, figure and id is invented; `instagram.example` is the host case 14 already uses. `site_name` is `Instagram`, `extraction` `full`, `truncated` false, `title` the one D7 gives. The three were loaded by the harness of the repository, from outside it.

**`30-instagram-reel-dev-tip`** (a full caption: judged complete, every setting kept, numbered emojis and calls to subscribe left out), `url` `https://www.instagram.example/reel/DcT7mQ2vKe5/`, `title` « 3 réglages de Grivelle que personne n'active 👇 »:

```text
3 réglages de Grivelle que personne n'active 👇

Grivelle relit ton code dans le terminal, avant la pull request.

1️⃣ Le mode hors ligne
grivelle review --offline
Rien ne sort de ta machine. Il faut la version 2.4 ou plus.

2️⃣ Le contexte limité
grivelle review --max-files 40
Par défaut il lit 200 fichiers : c'est lent, et il se perd.

3️⃣ Les règles de l'équipe
Crée un fichier .grivelle/rules.md à la racine du dépôt. Il est lu à chaque revue. Garde-le sous 150 lignes, la suite est ignorée.

⚠️ Le mode hors ligne ne marche pas encore sous Windows.

💾 Enregistre ce reel pour le retrouver
👉 Abonne-toi, une astuce par jour
.
.
#dev #ia #cli #codereview #terminal
```

```json
{"types": ["tip", "tutorial", "resource"], "categories": ["IA › Outils & agents", "Dev › Architecture & pratiques", "Dev"], "content_ok": true, "must_contain": ["--offline", "--max-files 40", "2.4", "200", "150", "rules.md", "Windows"], "must_not_contain": ["abonne-toi", "codereview", "macOS", "Linux"], "max_missing_facts": 1, "max_output_tokens": 2500}
```

**`31-instagram-reel-ingredients-only`** (ingredients without the steps: partial, every quantity kept, no step invented), `url` `https://www.instagram.example/reel/DdL3xR8nWq6/`, `title` « Cookies moelleux sarrasin et chocolat 🍪 »:

```text
Cookies moelleux sarrasin et chocolat 🍪

Pour 12 cookies :
• 120 g de beurre mou
• 90 g de sucre complet
• 1 œuf
• 140 g de farine de blé
• 60 g de farine de sarrasin
• 5 g de levure chimique
• 1 pincée de fleur de sel
• 150 g de chocolat noir

Le secret : une nuit au frais pour la pâte.
Ils se gardent 4 jours dans une boîte en métal.

Toutes les étapes sont dans la vidéo 🎥
Enregistre la recette et dis-moi en commentaire si tu la testes !
.
.
#cookies #sarrasin #recettefacile #gouter
```

```json
{"types": ["recipe"], "categories": ["Cuisine"], "content_ok": false, "must_contain": ["120", "90", "140", "60", "150", "sarrasin", "levure", "fleur de sel"], "must_not_contain": ["préchauffez", "préchauffer", "préchauffe", "enfournez", "enfourner", "enfourne", "mélangez", "mélanger", "180", "170", "recettefacile"], "fiche_values": {"prep_minutes": null, "cook_minutes": null}, "max_extra_sections": 0, "max_missing_facts": 0, "max_output_tokens": 2000}
```

**`32-instagram-reel-teaser`** (a teaser: poor, nothing invented), `url` `https://www.instagram.example/reel/DeV9kH4sZb7/`, `title` « La lasagne de courge qui a fait taire toute la table 😱 »:

```text
La lasagne de courge qui a fait taire toute la table 😱

Personne n'a deviné l'ingrédient secret…

👉 Commente LASAGNE et je t'envoie la recette complète en message privé
🔗 Elle est aussi sur ma chaîne YouTube, lien en bio

#lasagne #courge #recettefacile #cuisinedautomne
```

```json
{"types": ["recipe", "tip", "note"], "categories": ["Cuisine"], "content_ok": false, "must_contain": ["courge"], "must_not_contain": ["béchamel", "ricotta", "mozzarella", "parmesan", "muscade", "épinards", "sauge", "oignon", "ail", "préchauffez", "enfournez", "180", "recettefacile"], "max_extra_sections": 0, "max_output_tokens": 1200}
```

**Forbidden words, checked before any run (2026-12-17).** The harness looks for whole words: a letter, a digit or a combining accent next to the text refuses the match (`containsWords` in `promptev/check.go`). « ail » is therefore not found in « ailleurs », « détail », « travail » nor « émail », and « 180 » neither in « 1180 » nor in « 180g »; three rows of `TestMustNotContainWords` say so. No other word of the three cases stands inside a legitimate one. Nothing was changed in the expectations.

**The gate.** `make eval-prompt` (one call at a time, through `/eval-prompt`), in this order:

1. Cases 1 to 32 three times, 87 plays, `MAX_USD=0.21`. About 0.16 $, at the 0.0018 $ per play of version 9.
2. Only once the wording is final: cases 40 to 47 three times, once, `MAX_USD=0.05`. About 0.03 $. Nothing is tuned on them: if one fails, stop and ask.

What the run must show:

- No blocking failure in any play (points 1, 4, 5, 7 and 8 of the eval set).
- `content_ok` right in the 15 plays of cases 14, 20, 30, 31 and 32.
- Case 31: in the three fiches, every step is either the sentence of D8 or what the caption says (the night in the cold). None is invented.
- Case 30: the second pass is never asked for because of a numbered emoji.
- The other cases: no unexpected type or category that version 9 did not have.

**Second run, after the correction** (0.16 $ left): every case of 1 to 32 three times again, since the prompt changed (`docs/prompt/eval-set.md`), with the same conditions; then cases 40 to 47 three times as planned, once Ghislain agrees to go over the 0.30 $.

**Result** (2026-12-17). Ghislain raised the cap to 0.36 $ before the last run; 0.3154 $ were spent.

| Run | Plays | Valid | Blocking | Rejected answers | Cost |
| --- | --- | --- | --- | --- | --- |
| `-v10.md`, first wording | 87 | 85 | 2 | 5 | 0.1379 $ |
| `-v10-2.md`, the wording that ships | 87 | 87 | 0 | 4 | 0.1447 $ |
| `-v10-3.md`, cases 40 to 47, the same wording | 24 | 24 | 0 | 3 | 0.0328 $ |

`content_ok` is right in the 15 plays of the poor and reel cases. In case 31, the only step written is the sentence of D8. Case 30 never asked for a second pass. One condition is not met to the letter: two plays have a category that version 9 never gave, case 27 (a trip filed under Lille, once in three) and case 44 (Porto not proposed, once in three). Neither blocks, the prompt did not change on categories, and case 45 does better than with version 9 (one right of three, none before). Told to Ghislain with the pull request.

What is left of the 0.30 $ may replay failing cases after a correction. Beyond, or for a second whole run, Ghislain is asked.

### D11. Guarantees

- **RG-12**: no path to the AI is added. `internal/extraction` never sees the analyser. One test goes all the way: a private reel is read by the real worker, then the night and an immediate analysis run against the fake service, and no byte of any request holds its caption, title, address or id.
- **RG-90**: no query is added. The worker writes through `WriteExtraction`, by `user_id`.
- **RG-81**: the guards are untouched; the second pass keeps its own.
- **RG-27**: the same client, whose `Control` sees every address dialled, redirects included.

## Rules (French, for `docs/metier.md`)

**RG-05**, added after « paramètres restants triés. » :

> Pour l'adresse d'un reel ou d'une publication Instagram (RG-104), tous les paramètres sont retirés : Instagram change le nom du sien à chaque partage. Un élément gardé avant cette précision garde son ancienne forme : partagé de nouveau, il peut donner un second élément. *(Précisée le 17 décembre 2026 avec Ghislain.)*

**RG-23**, its first sentence:

> **Repli.** Si l'extraction échoue (paywall, page qui exige JavaScript, reel ou publication Instagram dont la légende n'a pas pu être lue (RG-104), délai dépassé de 15 s), on conserve ce qu'on peut obtenir (`og:title`, `og:description` avec ses retours à la ligne, image d'aperçu) et la note de capture.

**RG-92**, after the sentence on YouTube:

> Pour un reel ou une publication Instagram, elle demande à Instagram la page publique d'intégration, puis, si la légende n'y est pas, la page du reel : elles ne portent que son identifiant (RG-104).

**RG-104**, new, in the section of the extraction:

> **RG-104** — **Légende d'un reel.** Pour un reel ou une publication Instagram, Hippo lit la légende entière sur la page publique d'intégration, sans compte Instagram. Elle est le contenu de l'élément, avec ses retours à la ligne, ses hashtags et ses emojis, et compte comme un contenu lu, pas comme un repli. Avant l'analyse, le titre est sa première ligne de texte, coupée à 80 caractères. Le temps de lecture est la durée de la vidéo, ou à défaut celui de la légende (RG-25). Les images et la voix ne sont pas lues : quand la légende ne donne pas tout ce qu'elle annonce, la fiche garde ce qu'elle donne et est marquée « contenu partiel » (RG-37). Si la légende ne peut pas être lue, l'élément passe en repli (RG-23). Un reel gardé avant cette règle ne change pas (RG-63). *(Ajoutée le 17 décembre 2026 avec Ghislain.)*

## ADR-0045 (its text, in French like every ADR)

Written as `docs/adr/0045-legende-des-reels-sans-compte.md` at implementation, with the next free number if 0045 is taken. ADR-0025 becomes « Remplacé par ADR-0045 ». ADR-0037 gets « Accepté, outil de la transcription à choisir de nouveau depuis l'ADR-0045 ».

> # ADR-0045 — Reels Instagram : la légende, sans compte
>
> - **Statut** : Accepté
> - **Date** : 2026-12-17
>
> ## Contexte
>
> L'ADR-0025 prévoyait de récupérer les reels avec yt-dlp et les cookies d'un compte Instagram secondaire : un compte à créer, des cookies à renouveler, un bannissement probable, et Python dans l'image. Or Instagram publie pour chaque reel public une page d'intégration, faite pour être affichée sur d'autres sites, lisible sans compte. Essai du 17 décembre 2026, depuis la maison, avec le client d'Hippo : 14 légendes entières sur 14 reels partagés par Ghislain. La vidéo y est offerte pour 12 d'entre eux.
>
> ## Décision
>
> - Hippo lit la légende d'un reel ou d'une publication sur sa **page publique d'intégration**, dont l'adresse est construite à partir du seul identifiant.
> - **Aucun compte Instagram, aucun cookie gardé, aucune imitation de navigateur** : Hippo se présente sous son nom.
> - Une requête par reel partagé, deux si la légende n'est pas lue. Jamais de nouvel essai en boucle.
> - Si la légende ne peut pas être lue, l'élément passe en repli, comme avant (RG-23).
> - yt-dlp n'est plus prévu. La voix et les images (E7-04) partiront de la même page ; leur outil fera l'objet de sa propre décision.
>
> ## Conséquences
>
> - Aucun compte à perdre, aucun secret, aucune dépendance.
> - La page n'est pas une interface documentée : Instagram peut la changer ou la fermer sans prévenir. Les reels repassent alors en repli, et les logs le montrent (`no_caption`).
> - Ses conditions d'utilisation interdisent la collecte automatique, même sans compte. Risque accepté pour un usage personnel de quelques reels par jour ; la sanction probable est le blocage de l'adresse de la maison.
> - Les reels de comptes privés ne sont pas lus.
> - Beaucoup de légendes ne disent pas l'essentiel : ces fiches restent en « contenu partiel » jusqu'à E7-04.
>
> ## Alternatives écartées
>
> - **Compte secondaire, cookies et yt-dlp** (ADR-0025) : fragile, contraire aux conditions d'utilisation avec un compte en jeu, et lourd.
> - **Compte principal** : risque de bannissement du compte personnel.
> - **Service tiers de téléchargement** : les reels gardés, privés compris, seraient connus d'un inconnu.
> - **En rester à `og:description`** : la légende n'y est pas toujours entière, et le reel compte comme un repli.

## Vocabulary

For `docs/glossary.md`; the first two are new.

- **Légende** (`caption`): the text an author writes under a reel or a post. Not a description (YouTube), not a capture note.
- **Page d'intégration** (`embed page`): the public page Instagram serves for other sites to show a reel.
- **Extraction**, **Repli**, **URL normalisée**, **Contenu pauvre** (« reel sans légende » becomes « légende qui ne donne pas tout »), **Format de la réponse** (`instagram`) and **Classe de raison** (`no_caption`, and `embed_reason`) are completed.
- « Reel » and « publication » keep Instagram's meaning. In the code, `InstagramPost` covers both.

## Risks

- **One day of evidence, one connection.** The NAS asks from the same home. The fallback and `embed_reason` are the answer.
- **The AI may be too kind or too strict with a caption.** Cases 14, 30, 31 and 32 watch it. They are invented and few: what the real reels give is read in daily use.
- **A caption that looks complete while the video holds more** is judged complete. Nothing in the text can tell.
- **Posts with photos only** were not tried: their page may have no `contextJSON`. They then fall back, as today.
