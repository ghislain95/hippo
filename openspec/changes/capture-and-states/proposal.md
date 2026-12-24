# Proposal

Backlog: E10-08 (epic « Refonte visuelle »).

Rules: RG-01, RG-02, RG-03, RG-04, RG-06, RG-09, RG-10, RG-12, RG-71, RG-79, RG-92, RG-96, RG-97, RG-128, none of which changes · ADRs: ADR-0012, ADR-0027, ADR-0051, ADR-0056. No new ADR.

## Why

Three moments still have the look, or the silence, of before the art direction. The app opens on a blank screen, then on a home whose texts come a moment later. After « Enregistrer », nothing says what became of the capture. The screens that have nothing to show each say it in their own way: the same server that does not answer has two icons. Ghislain decided on 24 December 2026 to add `expo-splash-screen`, for a launch screen with the mascot.

## What Changes

- **The launch**: the mascot on its line, at once, on the colour of the page, in light and in dark. It leaves by a short fade as soon as the first screen can be read, after four seconds at most, and never waits for the network.
- **« Capturer »**: the same touches, words, keyboard, paste, errors and duplicates. The three forms have their icon, the content and its note share one card, the photo chosen is shown whole and larger.
- **After a capture**, a message, once the sheet is closed: « Enregistré. Hippo le range dans la nuit. » when the server has it, « Envoi en cours… » when the answer takes longer, « Gardé sur l'iPhone. Il partira dès que possible. » when nothing is being sent or the sending ends without an answer. It never says more than what is known.
- **One form for every screen with nothing to show**: a drawing, a title, a short text, and a button when there is something to do. The same cause has the same icon everywhere. `design.md` lists every state, before and after.
- **The mascot in four of them only**: an empty library, a search that finds nothing, a review with nothing new, the end of a review. Never with an error, a refusal or a wait.
- **Three texts get clearer**: « Effacer la recherche » when there is no filter to remove, « Aucun élément pour l'instant. » on an empty page, a sentence under « Page introuvable ». « Accès refusé » offers « Réessayer » in the review too, as elsewhere.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `app-shell`: the launch screen; the one form of a screen with nothing to show; the unknown link.
- `capture-screen`: what is said after a capture; the photo chosen, whole.
- `ink-drawings`: where the mascot may be.
- `library`: the button and the text of an empty list.
- `item-fiche`: the message of a filing stands above what floats over the fiche.
- `review-screen`: « Réessayer » after a refused access.
- `follow-screens`: the empty list of the followed events, in a title and a text.

## Non-goals

- The share extension and the widget: nothing changes there, neither code nor look (`design.md`, D7).
- An animation at each launch, a line that catches the capture: a gesture made every day does not wait for a drawing.
- A preview of the page or of its cover in « Capturer », a photo taken from the camera, several photos.
- The system's paste button, which would spare the question iOS may ask: the paste stays as it is.
- The alerts of the management gestures (« Pas de réseau »), the sync line, the texts of the widget.
- The empty rows and sections inside a screen that shows something else: they stay discreet.

## Impact

- **AI cost, API contract, database schema, prompt and fiche schemas**: none.
- **Private items**: the message of a private capture never says that Hippo files it at night; « Privé » is off at each opening, as today. Nothing more is sent, nothing is logged.
- **Persisted data**: none. The queue of the captures keeps its schema.
- **Dependencies**: `expo-splash-screen` `~58.0.16`, the version of the SDK 58, accepted by Ghislain on 24 December 2026. No other.
- **Native rebuild**: the launch only (group 4). Everything else is JavaScript.
- **Order of merges**: `today-scene`, `library-tiles` and `web-supplement` first. Groups 1 to 3 need nothing from them, and share two files with them, `tokens.json` and the texts of the review.
- **Missing rules**: none.
- **User QA: yes**, by daily use.
