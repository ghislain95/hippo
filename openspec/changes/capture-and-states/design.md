# Design

## Context

- **At a cold launch**, iOS shows a storyboard without image (white, or black in dark), then the app draws nothing until the chosen theme is read, then Aujourd'hui draws its sky and its date, with an empty panel, until the copy has answered.
- **« Capturer »** works well (`capture-screen`): kept on the iPhone first, sent after. But its closing is the only confirmation, and a refusal is told only by the line of « À envoyer ».
- **A screen with nothing to show** has a brick, `ui/StateMessage`, used in six places. Eight other screens write their sentence alone, or as the discreet `Notice` made for a part of a screen.
- `today-scene`, `library-tiles` and `web-supplement` are merged before this change is coded.

**Touched**: `app/src/features/launch/` (new), `app/src/ui/` (`StateMessage`, `ChoiceSegment`, `theme/tokens.json`), `app/src/features/{capture,offline,library,review,news,shopping,follow,edition,fiche,navigation}/`, `app/index.ts`, `app/src/app/_layout.tsx`, `app/app.config.ts`, `app/art/`, `app/assets/icon/splash-*.png`.
**Contract, migration, schema of the queue, prompt, fiche schemas**: none. **`user_id`, budget**: not on these paths. **Private items** (RG-12): D5.

## D1. The launch: who holds it, until when

`features/launch/launchScreen.ts` is the only importer of `expo-splash-screen`:

```ts
/** Keeps the launch screen until `showApp`, `LAUNCH_LIMIT_MS` (4,000) at most. */
export function holdLaunchScreen(): void;
/** Shows the app, once: later calls do nothing. */
export function showApp(): void;
```

`features/launch/holdAtStart.ts` calls the first as it is loaded, and is the first import of `index.ts`, as `morningTask` for the background task: imports run before the code of a file, so a call written in `index.ts` would come after the whole app is loaded.

`features/launch/LaunchEnd.tsx`, mounted once under `SyncProvider`, after the screens, draws nothing and calls `showApp` as soon as the first screen can say something true:

- `useCopyGate` is no longer `blank`: the copy is open, or it cannot be, or it says why it holds nothing;
- and, with a copy already synced, no query of the copy (`['offline', …]`) is still at its first reading: `useIsFetching` with a predicate on `state.data === undefined` (`app/node_modules/@tanstack/react-query/src/useIsFetching.ts:40`);
- both still true one frame later: a block that starts its own reading once the first has answered (the edition, then the buttons of « À lire ») makes them false again, and the frame is cancelled.

It knows no screen: opened by the widget on an event, or by a link on a list, the app waits for that screen, as only the tab shown reads the copy (`useCopyQuery`, `subscribed`). It never waits for the network: the statistics and « Ta veille » are not under that key.

| Case | When the launch screen leaves | What is then seen |
| --- | --- | --- |
| Copy already synced, with or without network | its first readings have answered | the first screen, whole |
| First launch, or copy erased | the copy is open and the first sync runs | « Première synchronisation » |
| Never synced, no server or refused access | at that answer, or at the start of the sync | the first sync, then why it failed |
| The copy cannot be opened | at once | « Copie locale indisponible » |
| The copy never answers | 4 s after the start of the JavaScript | the app as today: date, buttons, empty panel |
| An error nobody catches | at once: expo-router hides it (`expo-router/build/utils/splash.js:93`); at the limit otherwise | the error of iOS or of Expo |
| iOS refuses to keep it, or refuses the fade | at its first drawing, at the limit at the latest | the app as today |
| A native build older than this change, without the module | at its first drawing: the package does nothing without its native part (`expo-splash-screen/build/SplashScreen.native.js`) | the app as today |
| Started by iOS in the background (RG-135) | same rules, unseen | the app, at its next opening |

The limit is a safety, not a duration: it is never waited for when the copy answers. It is armed before anything else and outside React, so that no failure of what follows can keep the launch screen. It was 1.5 s: on a busy Mac the simulator reached it before React had drawn anything, and the mascot left on an empty window for half a second (« The native checks »). 4 s is twice the longest start seen there; a wait that long only happens when something is wrong, and the mascot says more than an empty page.

**It leaves by a native fade of 200 ms** (`setOptions({ fade: true, duration: 200 })`, `SplashScreenManager.swift:46`), the same with reduced motion: nothing moves. It also carries the last frame an image may need to be decoded.

**A theme forced in Réglages against the one of iOS is a limit**: iOS draws the launch screen in its own theme before any JavaScript runs, then the drawing takes the forced one at once, without a fade, when the choice is read, as React Native forces the whole window (`RCTAppearance.mm:124`). One change, early, on the drawing; the first screen is right from its first image. Forcing the theme only as the drawing leaves would move that change to the native bars of the first screen, against `settings-screen` (« applied before the first screen »).

**The status bar over it is the one of the page** (`LaunchEnd`): at night, the scene of Aujourd'hui, already mounted below, would write it in ivory on the light launch screen. The one of the scene comes with the first screen.

*Source*: with `preventAutoHideAsync`, neither the first drawing nor expo-router hides it (`SplashScreenModule.swift:21-34`, `SplashScreenManager.swift:29-32`; `expo-router/build/ExpoRoot.js:196` hides at the first mount otherwise, too early here).

*Discarded*: `Aujourd'hui` calling `showApp` itself (each other first screen would have to); the line that draws itself in 1.9 s (it would be added to every launch, several times a day); a first screen of ours that copies the drawing (iOS removes its own before React draws: the mascot would blink off); no limit (a copy that hangs would lock the app).

## D2. The launch: the native part

- **Dependency**: `expo-splash-screen` `~58.0.16`, named by the SDK (`app/node_modules/expo/bundledNativeModules.json:88`), by `npx expo install`. Its own dependencies are already in `package-lock.json`.
- **`app.config.ts`**: the plugin with `image: './assets/icon/splash-light.png'`, `imageWidth: 440`, `backgroundColor`, and `dark: { image: './assets/icon/splash-dark.png', backgroundColor }`. The two colours are read from `tokens.json`, never written twice.
- **What the prebuild then writes**, in the target of the app only: an image set and a colour set, light and dark, the storyboard, `UILaunchStoryboardName` and `UIUserInterfaceStyle: Automatic`, already the present value (`plugin/src/withIosSplashInfoPlist.ts:27-46`). One pod more, iOS 16.4 and later. **It needs a native rebuild**: the development build, then the IPA.
- **The share extension and the widget are not touched**: they have their own targets, without storyboard of launch nor this pod, and the module refuses to run in an extension (`SplashScreenManager.swift:15`). Checked on the release build (« The native checks »).
- **One door**: ESLint refuses `expo-splash-screen`, and the `SplashScreen` of `expo-router`, outside `launchScreen.ts`.
- **The drawings**: 440 points wide, the widest iPhone, so that the line reaches both edges; a narrower one crops its ends only, the mascot stands in the middle. At three pixels a point that is 1,320 pixels: `build.mjs` makes these two at that size instead of 1,024, then `make art`.

## D3. « Capturer »

Same file, same reducer, same checks, same question when it is left. What changes is what is drawn:

- `ChoiceSegment` takes an optional `icon` by option: `link`, `note.text`, `photo`. Réglages keeps its segments without icon.
- **One card** for the content and « Note (facultative) », a hairline between them, `spacing.md` between the cards. By the tokens, « Privé » ends about 319 points under the bar instead of 328: above the keyboard on an iPhone 667 points high too, at the standard text size (heights of the bar and of the keyboard: unverified).
- **« Coller »** is a filled pill at the end of the first line, 44 points high, under the thumb that opened the sheet and that will touch « Enregistrer ».
- **The photo** is shown whole (`contain`), 160 points high (token `sizes.photoPreview`), then its line, then « Choisir une autre photo ». React Native decodes it at the size drawn (`RCTImageUtils.mm:324-335`).
- **« Privé »** has the lock of the private items before its name; its sentence stays.

| Capture | Touches today | Touches after |
| --- | --- | --- |
| A link copied | « + », Coller, Enregistrer: 3 | 3 |
| The same, private | 4 | 4 |
| A note | « + », Note, (typing), Enregistrer: 3 | 3 |
| A photo | « + », Image, the photo, Enregistrer: 4 | 4 |

**It is not fewer touches.** The time won is around them: nothing to scroll to reach « Privé », nothing to open afterwards to know whether it left (D5). iOS may ask one question more at « Coller », as today: only its own paste button spares it, and the paste was to stay as it is.

*Discarded*: **the return key that saves** — someone who closes the keyboard to reach « Privé » would save a public item, sent to the AI at night (RG-12); a large « Enregistrer » in the page (under the keyboard as soon as the note grows, so the one of the bar would stay too, twice the same button); the name of the site or its cover under the URL (it says nothing the URL does not, and pushes « Privé » down); a long press on « + » (hidden).

## D4. What the engine must tell

`SyncEngine.capture` resolves with the `clientId` of the capture instead of nothing. `CaptureNotice` gains a kind, sent when the server settles any capture but a duplicate:

```ts
| { kind: 'settled'; clientId: string; accepted: boolean }
```

and `duplicate` gains its `clientId`. Both are told where the answer is already recorded (`captureReplay.ts`), after it is written. `CaptureNotices` ignores `settled`; « Garder » in the edition ignores the identifier, and keeps its own messages. No log, no content in a notice.

## D5. What is said after a capture

`features/capture/sayCapture.ts`, called by the sheet with the identifier, whether it is private, the engine and `useToast`: it outlives the sheet, listens to the notices for that identifier only, and speaks once, or twice for a slow sending that is refused or cut.

| What is known | Message | When |
| --- | --- | --- |
| Accepted | « Enregistré. Hippo le range dans la nuit. » | at the answer, never before 400 ms: the sheet is leaving |
| Accepted, private | « Enregistré. Privé : il attend dans À trier. » | same |
| Already in Hippo | none: « Déjà dans Hippo » says it | — |
| Refused | « Hippo a refusé cette capture. La raison est dans « À envoyer ». » | same |
| No answer yet, being sent (`isSending`) | « Envoi en cours… », then the refusal of that sending, or « Gardé sur l'iPhone… » when it ends without an answer | 1.5 s after it was kept, then at the end of the sending |
| No answer yet, not being sent: no network, refused access, waiting behind another | « Gardé sur l'iPhone. Il partira dès que possible. » | 1.5 s after it was kept |
| Taken back before (no longer in `capturesToSend`) | none | — |

Then it stops listening; after « Envoi en cours… », once that sending has ended, whatever its end. A sending cut has no notice: `onApplied`, then `isSending`, tell it; an answer has its notice before, so an accepted capture is never said kept. A capture sent later is told by « À envoyer », then by its item. The first words are those of the share extension: the same act has the same answer. The message is `ui/Toast`: over the tabs, 5 s, 10 s with VoiceOver, announced, the last one only. No vibration. A touch closes it (`closesOnTouch`, asked for by these messages only): at the largest text size, the one of a refusal covers the screen.

**RG-12**: the private message comes from the value taken with the capture, not from the sheet, and never says that Hippo files it at night; a test reads both.

*Discarded*: the message at the press, « Enregistré », from the last known state of the network: false when the server has just been lost, and followed at once by « Déjà dans Hippo » for a duplicate.

## D6. One form for a screen with nothing to show

`ui/StateMessage` gains `mascot?: Pose` (instead of `icon`, never with it) and its `text` becomes optional. The heights of the mascot are in the brick: 112 points awake, 96 asleep, 72 diving. It is not drawn at the accessibility text sizes (`useAccessibilityTextSize`); it moves by `useAmbient`, so for a minute at most.

- **A whole screen** uses `StateMessage`. **A part of a screen** that shows something else keeps `Notice` or its row (`EmptyRow`).
- **One icon by cause**, in one place, `ui/stateIcons.ts`: `noAnswer` `icloud.slash`, `tokenRefused` `key`, `failed` `exclamationmark.triangle`, `gone` `questionmark.circle`. Today « Ta veille » has `wifi.slash` and the triangle for the first two.
- **« Réessayer »** follows every error of the server, « Accès refusé » of the review included: the access may have been put right on the NAS.

Whole screens. « = »: the text does not change.

| Where | Text today | Text after | Drawing | Action |
| --- | --- | --- | --- | --- |
| Any tab, first sync | Première synchronisation · Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne. | = | activity indicator | — |
| Any tab, nothing copied | Serveur injoignable · Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie. | = | `noAnswer` | Réessayer |
| Any tab, nothing copied | Accès refusé · Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. | = | `tokenRefused` | Réessayer |
| Any tab, nothing copied | Synchronisation en échec · Hippo n'a pas pu copier ta bibliothèque. | = | `failed` | Réessayer |
| Any tab | Copie locale indisponible · Ferme puis rouvre l'appli. | = | `failed` | — |
| Aujourd'hui | Rien à lire · Partage un lien, un texte ou une image… | = | `checkmark` (the mascot is in the scene) | — (« + » is in the bar) |
| Library, empty | Encore rien à ranger · Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit. | = | **mascot awake** | Capturer |
| List, search | Aucun résultat · Aucun élément ne contient tous ces mots. | = | **mascot diving** | ~~Retirer les filtres~~ **Effacer la recherche** |
| List, filters, with or without search | Aucun résultat · Aucun élément ne correspond à ces filtres. / … tous ces mots avec ces filtres. | = | **mascot diving** | Retirer les filtres |
| List, page of a category, a type, a tag | Rien ici · Aucun élément ne correspond. | Rien ici · **Aucun élément pour l'instant.** | `tray` | — |
| Review, reading | (indicator, « Chargement de la revue… ») | = | activity indicator | — |
| Review | Pas de réseau · La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. | = | `noAnswer` | Réessayer |
| Review | Accès refusé · Le token de l'appli… | = | `tokenRefused` | **Réessayer** (none today) |
| Review | Revue indisponible · Le serveur a répondu HTTP N. | = | `failed` | Réessayer |
| Review, empty | Rien de neuf · Aucun élément rangé depuis ta dernière revue. / … pour l'instant. | = | **mascot asleep** | Terminer, in the bar |
| Review, last page | Tout est vu · … | = | **mascot awake**, first of the cascade | Terminer la revue |
| Shopping list, never received | Liste pas encore reçue · Elle arrive avec la prochaine synchronisation… | = | `noAnswer` | Réessayer |
| Shopping list, never received, refused access | Liste pas encore reçue · (the same) | Liste pas encore reçue · **Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.** | `tokenRefused` | Réessayer |
| Shopping list, never received, error of the server | Liste pas encore reçue · (the same) | Liste pas encore reçue · **Hippo n'a pas pu copier ta bibliothèque.** | `failed` | Réessayer |
| Shopping list | Rien à acheter · Ouvre une recette… | = | `cart` | Voir les recettes |
| Ta veille, reading | Lecture de ta veille… · Hippo demande tes thèmes et tes sources au NAS. | = | activity indicator | — |
| Ta veille | Hors ligne · Ta veille se règle quand le NAS répond. | = | `noAnswer` (`wifi.slash` today) | Réessayer |
| Ta veille | Pas encore là · Cette page arrive avec la prochaine mise à jour du NAS. | = | `failed` | Réessayer |
| Ta veille | Accès refusé · Le token de l'appli… | = | `tokenRefused` (triangle today) | Réessayer |
| Ta veille | Le NAS n'a pas pu répondre · Ta veille se règle quand il répond. Réessaie dans un instant. | = | `failed` | Réessayer |
| Ta veille, a source | Cette source n'existe plus. (text alone) | = | `gone` | — |
| Ta veille, a topic | Ce thème n'existe plus. (text alone) | = | `gone` | — |
| Nouvelles suivies | Tu ne suis aucune nouvelle. Ouvre un événement… (banner) | **Aucune nouvelle suivie** · Ouvre un événement de l'édition et touche « Suivre ». | `newspaper` | — |
| A followed event | Cette nouvelle suivie n'est plus disponible. (banner) | = | `gone` | — |
| Previous mornings | Aucun matin précédent. (banner) | = | `newspaper` | — |
| A previous edition, an event | Cette édition n'est plus disponible. (banner) | = | `gone` | — |
| Fiche | Cet élément n'est plus dans ta bibliothèque. (text alone) | = | `gone` | — |
| Unknown link | Page introuvable. (title alone) | **Page introuvable** · **Ce lien ne mène à aucune page de Hippo.** | `gone` | Aller à Aujourd'hui |

Parts of a screen, none of which changes: the texts of the edition in Aujourd'hui (« Un jour calme : rien à raconter. », « Rien de marquant. », « Rien d'utile à tes thèmes. », « Les sources n'ont pas pu être lues. », « L'édition de ce matin arrive vers 6 h 15. », « … n'est pas encore arrivée. », « Pas d'édition aujourd'hui. », « Cette édition n'est plus disponible. »); the states of a fiche (« Fiche prévue cette nuit », « Analyse en cours cette nuit », « Analyse en échec », « Pas de fiche », « Contenu partiel »); « Tu ne suis aucun thème. », « Tu n'as aucune source. », « Aucun thème suivi ne peut l'utiliser. », « Aucun flux trouvé »; « Aucun échec. », « L'export n'a pas abouti. »; « Aucune catégorie », « Aucun type », « Aucun tag » in the sheets; « Cet élément n'est plus dans ta bibliothèque. » in a sheet, half as high as the screen; the sync line, the offline search, the full resync; every alert.

**Left as they are, though the words differ**: « Serveur injoignable », « Pas de réseau » and « Hors ligne » for a server that does not answer. « Pas de réseau » is also the title of every refused gesture, in six specs: changing the review alone would make it contradict its own alerts. The icon now makes them one family; the words can be another change.

## D7. The share extension and the widget

Nothing changes. The extension already says « Enregistré », « Hippo le range dans la nuit. » and its errors, in the colours of the tokens, and D5 takes its words. To give it the title font or the mascot, a later change would add the font to its own target and `UIAppFonts`, and an image set of its own: weight in a process iOS keeps small, for a panel that closes by itself after 1.5 s.

## Worst cases

- **The launch limit is reached while the copy is slow** (a large migration of the copy): the app is as it is today, then fills in.
- **The first sync lasts minutes**: the launch screen left at its start; the count is on the sync line.
- **A duplicate answered after 1.5 s** (sent again once the network is back): « Gardé sur l'iPhone… », then « Déjà dans Hippo »: both are true.
- **Two captures in a row**: two listeners, one message at a time, the last one stays.
- **The app is left before the answer**: the message is shown under nothing; « À envoyer » tells the rest.
- **A photo of 20 MB**: rarely answered in 1.5 s, so « Envoi en cours… », as its line says « Envoi… »; refused at the end, its refusal is said.
- **A sending cut after « Envoi en cours… »** (NAS off, weak network: a link or a note after 15 s, a photo after five minutes and a half): « Gardé sur l'iPhone… », once, as its line says « Pas encore envoyée »; its next sending is not said.
- **The shopping list alone fails while the sync succeeds**: the engine does not tell why; the message stays the one of a server that does not answer.
- **« Synchronisation » at the two largest text sizes**: 435 and 383 points wide, more than an iPhone 402 points wide leaves on a page (354): cut in the middle. The title goes down one size (`body`) at the accessibility sizes and its sides are thinner: enough for « injoignable », and for « synchronisation » up to the third largest size. In the text of the shopping list, the same word is cut at the largest size on an iPhone 375 points wide.
- **A search typed letter by letter with no result**: the drawing stays mounted from one letter to the next (`useList`, `settled`); it does not enter again.
- **An iPhone 667 points high, keyboard open, no result**: diving is the lowest pose, 72 points; the button may need a scroll.

## Vocabulary

« Écran de lancement » (`LaunchScreen`, `features/launch/`): what iOS shows until the first screen can be read. In the glossary. « Capturer » and « Enregistrer » stay, not « Garder », which is the word for a news item (RG-125).

## Decided alone

1. The launch has no animation: the drawing, then a fade of 200 ms.
2. The limit of 4 s for the launch; the 1.5 s for the answer to a capture.
3. « Enregistrer » stays in the bar, not a large button in the page; the return key does not save.
4. A message after each capture, with the texts of D5; no vibration.
5. « Première synchronisation » keeps its activity indicator: the scene of Aujourd'hui already has the mascot, and a wait must show that something runs.
6. The mascot in four states, each with its pose; none at the accessibility text sizes.
7. « Aucun élément pour l'instant. », « Effacer la recherche », « Aucune nouvelle suivie », « Ce lien ne mène à aucune page de Hippo. », and « Réessayer » after a refused access in the review.
8. « Retirer les filtres » still clears the search too when both are active, as today.

## Risks

- **The launch screen kept by iOS**: iOS may show the one of the former build until the app is installed again (unverified). It goes with a reinstallation, which loses the captures not yet sent and the changes that wait: let them leave first.
- **A screen wider than 440 points** (an unfolded iPhone): the line stops before the edges, the mascot is whole.
- **The development build** shows its own launcher first: the launch is judged on a release build.
- **A launch screen that hides a real slowness**: the time from the touch to the first screen is written down before and after (task 4.7).
- **The question of the notifications** (RG-135) may come over the launch screen at the very first opening: iOS draws it above; the limit runs behind it.

## To check on a device

Once, on a release build, in light then dark:

1. From the touch of the icon to the first screen, ten times, before and after: no blank screen, no jump, the time written here.
2. The line of the launch reaches both edges; the drawing is sharp.
3. A theme forced in Réglages against the one of iOS; reduced motion; airplane mode; the widget opened on an event.
4. The sheet with the keyboard, « Privé » visible, on the narrowest simulator; a tall screenshot in « Image ».
5. The message after a link, a private note, a photo, without network; with VoiceOver, that the return to the screen does not cut it.
6. The four states with the mascot, then at the largest text size.

Seen on 24 December 2026, simulator iPhone 18 Pro, fictitious items: the launch in light and in dark, on a release build (measures below); the sheet in link and in note; the message after a link; a search without result; the unknown link, at the normal and at the largest text size. Not seen: a photo captured, the message without network, the message above what floats over a fiche (corrected after that look, held by tests), VoiceOver, the narrowest iPhone, a real one.

## The native checks: what is measured, and how

- **Two Release builds** for the iPhone 18 Pro simulator, each of a commit in its own worktree: « before », `97c321c`, the merge without the launch screen; « after », the commit of group 4. Release only: a Debug build opens on its own launcher, and its JavaScript is not the one of the iPhone.
- **The state**: a base of fictitious items with an edition of the day, the first sync done, Aujourd'hui on screen, then the app stopped. Ten cold launches of each, recorded.
- **The time** (4.1, 4.7): from the first change of the home screen, when iOS opens the app, to the first screen at rest. Read on the images, 60 a second, on the lower half of the screen, where neither the clock nor the mascot of the scene moves: the last one that differs from the final image (SSIM under 0.98). Median and longest below.
- **To look at**, on the images of one launch, light then dark: the mascot first, its line on both edges, no blank image, no empty panel before the content.
- **What the build holds** (4.6), on the « after »: the drawing in both themes, 1,320 pixels at `@3x`, both backgrounds, a storyboard of 440 points, `UILaunchStoryboardName` and `UIUserInterfaceStyle: Automatic`; `app/targets` as committed; the pod in the app, nothing of it under `PlugIns`.
- **What it decides**: an empty panel after the mascot, on a copy already synced, means that the limit was reached: it is then too short, and changes in `launchScreen.ts`, here and in the spec. An « after » longer than the « before » by more than the fade of 200 ms is said before merging.

| Release build, iPhone 18 Pro simulator | Median | Longest |
| --- | --- | --- |
| Before (`97c321c`) | 2,649 ms | 3,183 ms |
| After (`6dee1ef`) | 2,783 ms | 2,966 ms |

Measured on 24 December 2026, light theme, the Mac nearly idle: 134 ms more at the median, less than the fade. The first screen is whole from its first image, where it followed a white screen before.

- **1.3 s of black in both** came from the build, not from the app: `CODE_SIGNING_ALLOWED=NO` leaves a bundle whose resources iOS cannot validate (« Security error -67056 »), so it refuses to draw the launch storyboard in advance, then puts the app on a list it no longer tries. The same build signed ad hoc (`codesign --force --sign -`, extensions and frameworks first), installed after a restart: no black at all, the mascot is there while the icon grows. The times above therefore count that black, the same on both sides.
- **The limit of 1.5 s was reached** in three launches with the Mac busy (load over 30), in light and in dark, the first screen coming about half a second later: hence the 4 s.
