# Conventions de l'appli Expo

L'appli est une appli de lecture avant tout ([spec, « Application mobile »](../spec-v1.md#application-mobile)) : Expo, React Native et TypeScript strict, avec un development build ([ADR-0012](../adr/0012-appli-expo.md)). Commandes : `app/CLAUDE.md`.

## Organisation

```
app/
├── src/
│   ├── app/                routes expo-router (un fichier = un écran) et _layout.tsx
│   ├── api/
│   │   ├── schema.gen.ts   types générés depuis api/openapi.yaml (jamais édité)
│   │   ├── client.ts       client openapi-fetch : point d'accès HTTP de tout JSON
│   │   ├── download.ts     téléchargement natif de l'export (expo-file-system)
│   │   └── upload.ts       envoi natif d'une image capturée ; avec download.ts, seuls appels HTTP hors client.ts
│   ├── config.ts           configuration injectée au build (URL du serveur, token)
│   ├── features/<feature>/ hooks, composants et tests d'une fonctionnalité (today, library, fiche, explore, classification, review, settings, health, offline, capture)
│   ├── testing/            aides de test partagées entre fonctionnalités (captureConsole.ts, renderApp.tsx, fakeWrites.ts, fakeStats.ts, fakeFileSystem.ts, themeChoiceMemory.ts, phoneInUtc.ts, requestSignal.ts : un faux serveur lit le signal d'une requête par elle, sinon une annulation peut se perdre), jamais importées par l'appli
│   └── ui/                 composants transverses (ThemedText, Screen, Icon), dates, couleurs, useNow, et thème (theme/tokens.json)
├── plugins/                plugins de configuration Expo locaux (with-share-config.js)
├── scripts/                builds du simulateur et du .ipa (make build-ios-sim, make ipa)
├── targets/                extension de partage en Swift (voir « Swift de l'extension »)
├── app.config.ts           configuration Expo (nom, bundle id, plugins, variables de build)
└── jest.config.js, jest.globalSetup.js, eslint.config.js, tsconfig.json
```

- Une route (`src/app/`) reste mince : elle assemble des composants de `src/features/` ; aucun code hors route dans `src/app/` (convention d'Expo SDK 58).
- Imports internes par l'alias `@/` (`@/api/client`, `@/features/health/ServerStatus`).
- Ce qui sert à plusieurs fonctionnalités va dans `src/ui/` ; rien n'est dupliqué entre deux features.
- **Les templates de fiche vivent dans `features/fiche/templates/`** (change `item-fiche`, 7 décembre 2026), pas dans un `src/templates/` : seule la fiche s'en sert. Deux fichiers d'un même dossier ne diffèrent jamais que par la casse : macOS les confond, et jest résout l'un pour l'autre (`inlineText.ts` pur, `FicheText.tsx` son composant).

### Routes et navigation

Change `library` (3 décembre 2026), troisième onglet par le change `explore` (7 décembre 2026). Les écrans et leur contenu : [spec, « Application mobile »](../spec-v1.md#application-mobile).

| Fichier de `src/app/` | Rôle |
| --- | --- |
| `_layout.tsx` | `RootLayout` lit le thème choisi dans Réglages avant de dessiner, puis `RootStack` : fournisseurs et Stack racine (`anchor` sur `(tabs)`) : onglets ; `settings`, `capture`, `filter/[kind]`, `category/new`, `category/[id]`, `merge/[kind]/[id]`, `correct/[id]` et `annotations/[id]` en `formSheet` ; `ReplayRefusals` et `CaptureNotices` sous `SyncProvider` |
| `(tabs)/_layout.tsx` | onglets natifs (`expo-router/native-tabs`) : `(today)`, `(library)`, `(explore)` |
| `(tabs)/(today,library)/_layout.tsx`, `(tabs)/(explore)/_layout.tsx` | le Stack de chaque onglet (`TabStack`) : grand titre, boutons « Capturer » (＋) puis « Réglages » en `headerRight` |
| `(tabs)/(today)/index.tsx`, `(tabs)/(library)/library.tsx`, `(tabs)/(explore)/explore.tsx` | Aujourd'hui, Bibliothèque, Explorer ; Explorer n'a pas d'élément à lui : une ligne ouvre la Bibliothèque |
| `(tabs)/(today,library)/item/[id].tsx` | la fiche d'un élément (`features/fiche/FicheScreen`), dans l'onglet d'où il est ouvert ; ses boutons de barre sont `FicheMenu` |
| `(tabs)/(today)/review.tsx` | la revue de la nuit, ouverte par le bloc d'Aujourd'hui, dans la pile de l'onglet (retour « Aujourd'hui », un élément ouvert reste dans l'onglet) ; « Terminer » y remplace « Capturer » et « Réglages » en `headerRight` (`features/review/ReviewScreen`, change `review`). Le `_layout.tsx` de `(today,library)` déclare `index` et `review` pour le segment `(today)` dans un tableau, pas un fragment : la pile lit ses écrans parmi ses enfants directs |
| `capture.tsx` | la feuille « Capturer » (`features/capture/CaptureScreen`, change `app-capture`), en pleine hauteur (`sheetAllowedDetents: [1]`) : son formulaire est un seul réducteur pur (`captureForm.ts` : validité, tailles, ce qui est capturé), ses textes sont dans `texts.ts` |
| `category/new.tsx`, `category/[id].tsx` | créer une catégorie (paramètre facultatif `parent` : « Nouvelle sous-catégorie »), la modifier (`features/classification/CategoryForm`) ; un identifiant invalide ramène à Explorer |
| `merge/[kind]/[id].tsx` | choisir où fusionner une catégorie, un type ou un tag (`kind` : `category`, `type`, `tag` ; `id` : identifiant ou clé) ; tout autre lien ramène à Explorer (`features/classification/MergeTargetSheet`) |
| `correct/[id].tsx` | la feuille « Corriger » d'un élément (`features/classification/CorrectSheet`) : catégorie ou À trier, type, tags, en étapes dans la même feuille ; ouverte par `correctionHref(id)`, depuis la fiche et depuis la revue (« Corriger… ») ; un identifiant inconnu dit « Cet élément n'est plus dans ta bibliothèque. » |
| `annotations/[id].tsx` | la feuille « Annotations » d'un élément (`features/fiche/AnnotationsSheet`, `annotationsHref(id)`) |
| `+not-found.tsx` | un lien inconnu : « Page introuvable. » (`features/navigation/NotFoundScreen`) |
| `+native-intent.ts` | un lien d'élément ouvert à froid va dans Aujourd'hui (`features/navigation/initialPath`) |

La pile commune aux onglets est `features/navigation/TabStack`. Les composants transverses des écrans (`Button`, `HeaderButton`, `Notice`, `StateMessage`, `Icon`, `Badge`, `CategoryIcon`, `ChoiceRow`, `ChoiceSegment`, `FormSection`, `ContextMenu`, `ProgressBar`), l'annonce d'une erreur à VoiceOver (`useAnnounced`) et le texte d'un élément absent (`itemGone`) sont dans `src/ui/`. Pour ouvrir la feuille « Corriger », une autre fonctionnalité n'importe que l'`index.ts` de `features/classification` (`CorrectSheet`, `correctionHref`) ; la fiche réutilise aussi ses outils d'écriture en ligne (`dialogs`, `useClassificationWrites`, `useCloseSheet`, `problems`), comme la revue. `features/classification` n'importe rien de `features/fiche` : ce qu'elles partagent est dans `features/offline` (`useFicheEntry`) ou `ui` (`itemGone`).

- Les trois onglets se montent au lancement. `useSegments()` ne sert pas dans un écran : il est global.
- **Filtres de la Bibliothèque** : ils vivent dans le contexte `LibraryFilters`, au-dessus des onglets, jamais dans les paramètres de route. Chaque choix garde son nom, pour que sa puce reste lisible et retirable quand sa cible disparaît.
- **`openLibrary(filters)` est le seul chemin vers la Bibliothèque avec des filtres** (« Tout voir », une ligne d'Explorer). Il remplace tous les filtres, vide la recherche native, ramène l'onglet à sa liste puis y va. Ni `router.navigate('/library')` ni `dismissTo` ne suffisent : le premier empile une seconde Bibliothèque sur un élément ouvert, le second ne fait rien depuis un autre onglet.
- **Fermer une feuille qui tient une saisie** (change `app-capture`) : `usePreventRemove` d'expo-router. Il couvre d'un coup « Annuler » et le glissement vers le bas : `react-native-screens` refuse alors la fermeture native (`presentationControllerShouldDismiss`) et signale l'essai, que le même rappel reçoit. Avant de fermer soi-même la feuille (capture enregistrée), lever l'empêchement **et** appeler la fonction que le hook rend. La feuille Annotations, plus ancienne, coupe le geste (`gestureEnabled: false`).
- **Clavier au-dessus d'une feuille à en-tête translucide** : jamais `automaticallyAdjustKeyboardInsets` avec `contentInsetAdjustmentBehavior="automatic"`. À chaque mouvement du clavier, React Native borne le défilement sans la marge de l'en-tête, et le haut du contenu passe dessous (vu sur le simulateur iPhone 18 Pro, change `app-capture`). Ajouter la hauteur du clavier sous le contenu (`features/capture/useKeyboardHeight`) et remonter le champ actif, qu'iOS laisse sinon dessous aux grandes tailles de texte (`features/capture/useRevealFocused`).
- **Naviguer depuis l'extérieur des onglets** : `router.navigate` vers une route d'onglet, une feuille étant ouverte, empile une seconde `(tabs)` au-dessus d'elle. Depuis une feuille qui ne tient aucune saisie, `router.dismissTo` la ferme et ouvre la route dans les onglets existants (un échec de Réglages, `FailureRow`). `CaptureNotices`, qui ne sait pas quelle feuille est ouverte, n'offre « Ouvrir » que si les onglets sont l'écran montré.
- **Retour en haut d'une liste** : `features/library/BackToTop`. Le haut est `-useHeaderHeight()`, pas 0, avec `scrollToOverflowEnabled` : `react-native` borne sinon le défilement à 0, sous la barre native.
- **Le premier enfant d'un écran est sa vue qui défile** (`FlatList`, `ScrollView`), et le seul à la racine : `react-native-screens` n'attache le grand titre et les marges qu'à la première sous-vue. Ligne de synchro, puces et compteur sont le `ListHeaderComponent` (un élément, pas un composant en ligne) ; les états plein écran, le `ListEmptyComponent`. Avec `contentInsetAdjustmentBehavior="automatic"`.

## Données

- **Tout appel HTTP passe par `src/api/client.ts`** (openapi-fetch typé par `schema.gen.ts`, [ADR-0031](../adr/0031-generation-depuis-les-contrats.md)). Pas de `fetch` direct. **Deux exceptions**, les deux corps qui ne sont pas du JSON. L'image d'une capture (« Envoi d'une image », ci-dessous), et (change `settings`, 7 décembre 2026) l'archive de `GET /api/export`, téléchargée nativement par `src/api/download.ts` (`File.downloadFileAsync` d'`expo-file-system`), avec l'URL et le token de `readConfig()` comme `client.ts` : une archive de centaines de Mo ne passe pas par la mémoire de JavaScript (contrat 0.8.0).
- **Archive de l'export** : dans `Library/Caches/export/` (`Paths.cache`, hors des sauvegardes de l'iPhone), dossier créé avant chaque téléchargement (le déplacement natif l'exige) ; le fichier porte le nom donné par le serveur. Il est supprimé dès que la feuille de partage (`Share.share({ url })` de React Native) se ferme, quoi qu'on y ait fait, et quand le téléchargement échoue ; le dossier est aussi vidé au lancement (`clearExports()`, `_layout.tsx`), pour une archive laissée par une appli tuée. Fermer Réglages pendant le téléchargement l'abandonne (`AbortSignal`) : la feuille de partage ne s'ouvre jamais sur un autre écran. L'appli ne garde jamais d'archive (RG-92). Aucun log dans `features/settings/` ni `api/download.ts` (`git grep -n --untracked console app/src/features/settings app/src/api/download.ts` vide).
- **Envoi d'une image** (change `app-capture`, 15 décembre 2026) : `src/api/upload.ts` envoie `POST /api/items` en multipart par `File.upload` d'`expo-file-system`, qui lit le fichier par morceaux. Ses champs sont typés depuis `CaptureImageRequest` : un champ ajouté au contrat casse la compilation. `sessionType: 'foreground'` toujours : la session par défaut, en arrière-plan, attend le réseau au lieu d'échouer. Toute réponse est rendue, quel que soit son statut ; sans réponse ou annulé, l'envoi rejette. iOS coupe de lui-même un envoi après 60 s sans aucun octet échangé (`URLSessionConfiguration.default`, non réglable) : la borne de 330 s ne vaut que pour l'ensemble. Seul le rejeu l'appelle. Aucun log.
- **Lectures bornées** : `api/bounded.ts` annule une lecture du serveur après sa borne ou quand l'écran ne la montre plus ; `/healthz` et `/api/stats` y passent, 10 s (`READ_TIMEOUT_MS`).
- **Statistiques** (change `settings`) : `features/settings/useStats`, une seule requête `['stats']` pour Réglages et Aujourd'hui, relue à chaque montage et à chaque retour à l'onglet (`refetchOnMount: 'always'`, `TabFocusContext`), sans nouvel essai ; la dernière réponse reste en mémoire pour la session (`gcTime: Infinity`) et TanStack la garde après un échec : c'est elle que Réglages date (« Chiffres lus il y a 12 min. »). Rien n'est écrit sur le disque.
- État serveur : **TanStack Query** (clés de requête par ressource, invalidation après une mutation). Pas de copie des données serveur dans un état local, sauf la copie locale ci-dessous.
- État d'interface local (filtre ouvert, saisie en cours) : `useState` ou contexte, au plus près de l'usage.
- Les erreurs de l'API sont des problem+json : l'appli affiche `detail` et reconnaît les `type` métier (`urn:hippo:problem:<slug>`).

### Écritures de gestion

Les premières écritures de l'appli (change `explore`, 7 décembre 2026) : créer, modifier, accepter, fusionner, supprimer une catégorie ; renommer, accepter, fusionner un type ; renommer, fusionner un tag. Elles vivent dans `src/features/classification/`, réutilisé par la revue (E5-06).

- **Mutations TanStack** sous la clé `['classification']`, une par route (`useClassificationWrites`), par le client généré.
- **En ligne seulement, sans file** : `networkMode: 'always'` et `retry: 0`. Avec le mode par défaut (`online`), TanStack met une mutation **en pause** quand il croit l'appareil hors ligne : ce serait une file. Pas de `scope` non plus : il les sérialise, autre file. Sans réponse, le geste échoue et rien n'est gardé.
- **Une écriture à la fois**, pour toute l'appli : un geste pendant qu'une autre attend ne part pas (`busy`, lu dans le cache des mutations au moment de l'appel). L'écran qui porte les gestes montre « Envoi au serveur… » (`WritePending`).
- **Bornée** : 15 s (`WRITE_TIMEOUT_MS`), puis la requête est annulée.
- **Une synchronisation après chaque tentative**, réussie, refusée ou sans réponse, non attendue : c'est elle qui montre le changement. Une écriture de gestion n'écrit jamais la copie locale et ne garde pas la réponse comme état affiché ; le nom de tag retenu par le serveur arrive par la synchronisation. Seul `features/offline` écrit la copie ([Copie locale](#copie-locale)).
- **Issues** (`problems.ts`, pur) : `done`, `nameTaken` (`409 name-taken`), `gone` (`404`), `tokenRefused` (`401`), `noAnswer` (pas de réseau, `502`, `503`, `504`, borne atteinte), `refused` (tout autre statut, avec le `detail` du serveur tel quel), `busy`. Une issue garde un statut, un type de problème et le `detail`, jamais la requête.
- **Aucun log** : aucun appel à `console` dans `features/classification/` ni dans `features/review/` ; la relecture le vérifie (`git grep -n console app/src/features/classification app/src/features/review` doit être vide).
- **La revue les réutilise** (change `review`, 7 décembre 2026) : « Accepter » et « Renommer » d'une proposition passent par `useClassificationWrites`, « Fusionner » par la feuille `merge/[kind]/[id]` d'Explorer ; aucun chemin d'écriture n'est dupliqué (`features/review/useProposalGestures`). Renommer une proposition envoie le nom et `status: active` en **une seule** écriture ; le nom inchangé envoie `status` seul. « Corriger… » un élément de la revue (change `review-correct`, 8 décembre 2026) n'est pas une écriture de gestion : il ouvre la feuille « Corriger » par `correctionHref`, dont les écritures passent par la file ([Écritures d'un élément](#écritures-dun-élément)) ; son menu n'est donc jamais grisé, ni pendant une écriture de gestion ni hors ligne.
- **`askName` prend un verbe** facultatif pour son bouton de confirmation (`RenamePrompt.verb`, « Renommer » par défaut) : « Accepter » dans « Renommer et accepter » de la revue.
- **`mergeEvents`** dit à un écran qu'une fusion a été faite : la feuille de fusion est au-dessus des onglets, hors de l'arbre de l'écran qui l'a ouverte, et une route ne rend pas de résultat. `MergeTargetSheet` appelle `announceMerged` sur `done` seulement, avec le nom de la cible répondue ; `onMerged(listener)` rend sa désinscription, qui sert de nettoyage à l'effet qui l'appelle. Explorer ne l'écoute pas.
- **Terminer la revue** (`features/review/useCompleteReview`) : une mutation sous sa propre clé `['review']`, avec la même borne (`sendBounded`, exporté de `useClassificationWrites`), `networkMode: 'always'` et `retry: 0`. **Une écriture à la fois sur l'écran** : elle ne part pas pendant qu'une écriture de gestion attend, et les gestes ne partent pas pendant qu'elle attend. Elle envoie la chaîne `reviewed_until` **telle que répondue** par la revue affichée (aucun aller-retour par `Date`), jamais l'heure du téléphone ni la copie (RG-71). Sans réponse, « Réessayer » renvoie le même corps, sans risque (une date égale ne change rien) ; rien n'est gardé pour plus tard. Une synchronisation suit chaque tentative ; une fois répondue, l'écran revient sur Aujourd'hui (`useCloseSheet`).
- **La revue se lit une fois par ouverture** (`useReview`, `staleTime: Infinity`, `gcTime: 0`) et jamais après un geste : la relire déplacerait la borne sur des éléments jamais vus. Les cartes suivent la copie (`useReviewEntries`), la liste reste celle répondue.
- **Menu contextuel** : `ui/ContextMenu` est le seul fichier qui utilise `Link.Menu` d'expo-router (`git grep -n "Link.Menu" app/src`). Il ne décide rien : la ligne garde son propre `onPress`, le lien ne sert qu'au menu et sa navigation est toujours empêchée. Une même liste de gestes donne le menu et les actions d'accessibilité de la ligne (`ui/menuAccessibility`), pour que VoiceOver atteigne chaque geste sans appui long. **Son enfant** est un seul `Pressable` dont le `style` est un seul objet (`StyleSheet.flatten`), jamais un tableau ni une fonction de `pressed` : le lien lui passe ses props par un `Slot` de Radix, qui les jette sur iOS, et la ligne perd sa mise en page (vu sur le simulateur iPhone 18 Pro, 7 décembre 2026). L'état pressé se garde par `onPressIn` et `onPressOut`.

### Écritures d'un élément

Change `item-fiche` (E5-04, 7 décembre 2026). Les gestes de la fiche ne sont pas des écritures de gestion. Comportement : [spec, « Hors ligne »](../spec-v1.md#hors-ligne) et [« Fiche »](../spec-v1.md#fiche).

- **Les écritures de RG-102** (épingle, annotations, catégorie, type, tags, position de lecture, « Lu » et « Non lu ») passent **toujours** par la file, avec ou sans réseau : `useItemWrites()` (`features/offline/useItemWrites`), qui écrit la file, recalcule la ligne de la copie, prévient les écrans et demande un rejeu. Jamais par le client généré depuis un écran, jamais par `useClassificationWrites`. Une écriture ne rejette que si la copie est indisponible.
- **Les actions qui demandent le réseau** (`retry`, `analyze`, `delete`) ne passent jamais par la file (RG-33, RG-102) : `features/fiche/useFicheActions`, une mutation TanStack sous la clé `['fiche']`, `networkMode: 'always'`, `retry: 0`, une à la fois avec les écritures de gestion (`busy` lit les deux clés), par `sendBounded`, suivie d'une synchronisation. **Bornes** : 15 s (`WRITE_TIMEOUT_MS`), sauf l'analyse immédiate, **330 s** (`ANALYZE_TIMEOUT_MS` : les 5 minutes du serveur et une marge) ; une analyse sans réponse n'est jamais renvoyée. Ce qu'une issue annule part **avant** la synchronisation qui suit, dans la mutation même : une analyse réussie retire les positions en attente de l'élément (`dropPositions`, RG-62), une suppression réussie (ou déjà faite, `404`) arrête l'enregistrement de la lecture puis retire l'élément de la file et de la copie (`forgetItem`). Ce qui est dit : `actionOutcomes.ts`, pur.
- **Réglages les réutilise** (change `settings`, 7 décembre 2026) : chaque ligne d'« Échecs » (`features/settings/FailureRow`) appelle `useFicheActions(id, () => undefined)` et n'en utilise que `retry` ; aucune autre mutation de « Relancer ». Les raisons d'un échec viennent de `features/fiche/texts.ts` (`failureReasonOf`), jamais recopiées. La liste se lit dans la copie (`listFailed`, `features/offline/queries.ts`).
- **Menu natif** : `features/fiche/FicheMenu` est le **seul** utilisateur de `Stack.Toolbar` (`git grep -n "Stack.Toolbar" app/src`) : le bouton d'épingle et le menu « ⋯ » de la barre, chaque action avec son sous-titre, `destructive` et `disabled`. Il ne décide rien : la liste vient de `menu.ts` (pur), les gestes de `FicheScreen`.
- **Lecture** : `useReadingPosition` mesure la position sur le template seul et l'enregistre par `recordPosition` (à l'ouverture d'un élément « À lire », toutes les 5 s, à 95 %, en quittant) ; une position du minuteur ne prévient les écrans que si le statut affiché change.
- **Aucun log** : aucun appel à `console` dans `features/fiche/` (`git grep -n console app/src/features/fiche`, hors tests).

### Copie locale

La [copie locale](../glossary.md#lecture-et-organisation) du serveur, lue hors ligne ([ADR-0018](../adr/0018-lecture-hors-ligne.md), RG-97), vit dans `src/features/offline/` (change `offline-cache`, E5-09, 2 décembre 2026). Son comportement : [spec, « Hors ligne »](../spec-v1.md#hors-ligne).

- **Une seule porte vers la base** : l'interface `CacheDb` (`db/CacheDb.ts`). Seul `db/expoCacheDb.ts` ouvre la copie avec `expo-sqlite` (l'autre importateur, `features/settings/themeChoiceStore.ts`, n'ouvre que son propre fichier : [Dépendances](#dépendances)) ; seul `testing/` importe `node:sqlite`, et seuls les tests importent `testing/`. Tout le reste passe par `CacheDb`.
- **Un seul écrivain** : toute écriture passe par `CacheDb.write` (seule exception : `PRAGMA auto_vacuum` puis `VACUUM` à la création de la copie, qui ne peuvent pas tourner dans une transaction et précèdent tout autre écrivain), enchaînée sur une seule promesse et exécutée par `withExclusiveTransactionAsync` (sa propre connexion), en mode WAL. Jamais `withTransactionAsync` (il partage la connexion des lectures), jamais l'API synchrone d'`expo-sqlite` (elle bloque le fil JavaScript).
- **Dossier hors sauvegarde** : `hippo-cache.db` dans `Library/Caches/SQLite` de l'appli, déduit du dossier par défaut d'`expo-sqlite` (`Documents/SQLite`, sauvegardé par iOS) ; jamais `Documents`, jamais un conteneur partagé (RG-92). Un dossier par défaut d'une autre forme n'ouvre pas la copie.
- **La file d'écritures, un fichier à part** (change `item-fiche`, 7 décembre 2026) : `hippo-writes.db`, à côté de la copie (`db/openQueueInCaches.ts`, même adaptateur `openExpoDb(dossier, fichier)`, même chaîne d'écriture), avec sa propre version (`queue/queueSchema.ts`, version 2 : une migration est une entrée nouvelle de la liste, jamais une entrée modifiée, et garde ce qui attend) et la même empreinte de serveur et de token que la copie, jamais le token ; ouverte pour une autre empreinte, elle est vidée. Elle n'est jamais effacée avec la copie : la copie est jetable, la file est le seul endroit où vit un changement de l'utilisateur tant que le serveur ne l'a pas. Le moteur ouvre la copie et la file ensemble : l'une des deux indisponible rend la copie indisponible. Une seule classe écrit les écritures d'éléments, `queue/WriteQueue.ts`, une méthode par geste : un champ réécrit remplace sa ligne en attente, qui passe en fin de file ; « Lu » et une position fusionnent dans une seule ligne de lecture ; « Non lu » remplace les lignes de lecture d'avant ; une position après « Non lu » est une seconde ligne.
- **Les captures à envoyer** (change `app-capture`, 15 décembre 2026 ; comportement : [spec, « Captures à envoyer »](../spec-v1.md#captures-à-envoyer)) : la table `captures` du même fichier, écrite par `queue/CaptureQueue.ts` seule. Les types et la forme envoyée sont dans `captures.ts`, l'envoi dans `captureReplay.ts`, que `Replayer` lance après les écritures. Un écran passe **toujours** par `useCaptures.ts` : `useCaptureActions()` (`capture(brouillon)`, qui rejette si la capture ne peut pas être gardée et laisse alors la photo choisie en place ; `removeCapture(id)`, qui répond si elle a été retirée) et `useCapturesToSend()` (chaque capture et son état : `waiting`, `sending`, `refused`, `accepted`). `engine.onCaptureNotice` donne ce qui se dit une fois (`duplicate`, `imageLost`). Le code des écrans (`features/capture/`) importe `features/offline/`, jamais l'inverse.
- **Images des captures** : `queue/captureFiles.ts`, dans `Library/Caches/captures/`, nommées `<client_id>.<format>`. Le fichier est écrit avant sa ligne et effacé après elle ; le balayage à l'ouverture de la file (`sweepImages`) répare une appli tuée entre les deux, dans ce seul dossier. Les dossiers `ImagePicker` et `uploads`, qu'`expo-image-picker` et `expo-file-system` peuvent laisser, sont vidés tout de suite au lancement (`clearLeftoverPhotos()`, `_layout.tsx`, à côté de `clearExports()`), jamais par le balayage : il viendrait après l'ouverture de la file et pourrait effacer une photo déjà choisie. La feuille de capture appelle `clearPickedImages()` en se fermant (`features/capture/usePhotoPicker`, qui efface aussi une photo qu'iOS donne après la fermeture) et mesure une photo par `imageSize(uri)`, jamais par le `fileSize` du sélecteur. Aucun log dans `features/capture/` (`git grep -n "console\." app/src/features/capture` vide).
- **`items.item` n'est écrit que par la synchronisation** : c'est l'`Item` tel que le serveur l'a répondu, et `getItem` le rend tel quel. Les autres colonnes d'un élément (`is_pinned`, `read_status`, `content_type`, `category_id`, `summary`), ses lignes `item_tags` et sa ligne d'index montrent l'élément **avec ses écritures en attente** (`overlay.ts`, `overlayItem` : l'`Item` du serveur et ses écritures dans l'ordre de `seq`, la lecture par `reading.ts`, réplique de `editing.NextReading`). Les dates de création, de modification et d'analyse viennent toujours du serveur.
- **Un seul écrivain de ligne** : `writeItemRow` (`apply.ts`) écrit toute ligne d'élément, celles des pages (l'`Item` du serveur, sans écriture) comme celles de la superposition. Un nom de tag d'une écriture que la copie ne connaît pas encore est ajouté à la colonne `tags` de l'index (cherché tout de suite), jamais à `item_tags` (ni filtré ni compté avant la synchronisation qui apporte le tag).
- **La superposition est recalculée** (`recomputeOverlay`), toujours dans une écriture de la copie, en lisant la file **dans** cette écriture : après chaque page incrémentale (tous les éléments en file : la file est petite) ; au remplacement d'une complète, sur les tables `next_*` **avant** les renommages (`replaceCopy` prend ce recalcul en paramètre) ; après chaque écriture locale (`SyncEngine.writeItem`) et chaque écriture qui quitte la file ; à l'ouverture du moteur, qui répare une appli tuée entre l'écriture de la file et celle de la copie. Idempotente. Pas d'`ATTACH` : la file se lit sur sa propre connexion, et une transaction sur les deux fichiers n'est pas nécessaire puisque tout recalcul se refait.
- **Copie jetable** : version du schéma par `PRAGMA user_version` ; une migration est une entrée nouvelle de la liste, jamais une entrée modifiée. Une version inconnue ou une migration qui échoue efface la copie, qui se resynchronise.
- **Ajouter une colonne** (change `review`, migration 2, 7 décembre 2026) : `dataTables` et `createIndexes` sont **figés** avec l'entrée 1, qui les appelle (et `create` joue toutes les entrées : modifier `dataTables` ferait échouer l'`ADD COLUMN` de l'entrée suivante sur toute copie neuve). Une migration ajoute une étape (`addAnalysisColumn`) que son entrée **et** `createNextCopy` appellent, pour que la copie suivante d'une complète ait la même forme. L'entrée migre aussi la copie suivante d'une complète interrompue, quand elle existe, pour que la synchronisation reprenne à son curseur. Une valeur déduite des lignes gardées (la date d'analyse, de l'`Item` en JSON) se calcule en JavaScript, comme `apply.ts` ; une valeur illisible reste nulle plutôt que de faire échouer la migration, qui effacerait la copie.
- **Date de revue** : `sync_state.review_known` et `last_review_ms`, écrits par la dernière page seulement, dans la transaction de son jeton (`reviewDateOf`, `storeReviewDate`). Le moteur notifie quand elle change, même sur une page vide : sinon la page qui suit « Terminer » laisserait le bloc à l'écran.
- **Aucun log** : aucun appel à `console` dans `features/offline/`. Une erreur ne garde que sa catégorie, jamais une URL (elle porte le jeton), un corps, un message ni une requête. La relecture le vérifie (`git grep -n console app/src/features/offline` doit être vide).
- **Exception assumée à « pas de copie des données serveur dans un état local »** : les écrans lisent la copie, jamais l'API, par TanStack Query, avec des clés sous `['offline', …]`.
- **Lire la copie depuis un écran** (change `library`, 3 décembre 2026) : toujours par `useCopyQuery` (clé sous `['offline', …]`, sans nouvel essai, réseau ignoré, réponse précédente gardée, abonné seulement quand son onglet est à l'écran). Une copie indisponible (`null`) se distingue d'une liste vide ; une lecture qui échoue s'affiche comme une copie indisponible.
- **Toute liste de catégories lit `flattenTree`** (`features/offline/categoryTree.ts`, pur, change `category-levels`, 16 décembre 2026) : une ligne par catégorie, dans l'ordre d'Explorer, avec celles au-dessus d'elle et sa profondeur ; jamais deux boucles imbriquées sur `subcategories`. Le même fichier construit l'arbre (`categoryTree` : compteurs, couleurs, deux catégories l'une sous l'autre entre deux pages) et écrit un chemin (`pathOf`). Une requête SQL qui descend l'arbre de la copie est récursive, avec `UNION` et sans colonne de profondeur : c'est ce qui la fait finir sur une boucle.
- **Une liste est une seule requête à limite croissante** (50, 100…), jamais des pages par décalage : une copie qui bouge ne peut alors ni répéter ni sauter une carte.
- **Notifications** : le moteur ne notifie que si les captures à envoyer ou la copie visible ont changé ; pour la copie, après une page incrémentale ou au remplacement d'une complète ; jamais après une page de la copie suivante. Le `SyncProvider` groupe les invalidations de 300 ms.

## Configuration au build

L'URL du serveur et le token sont **injectés au build**, pour l'appli et pour l'extension ([ADR-0014](../adr/0014-extension-de-partage-autonome.md), [ADR-0016](../adr/0016-authentification-token.md)). Jamais écrits en dur, jamais commités. Procédure de Ghislain pour l'iPhone : [runbook iOS](../runbook-ios.md#5-construire-et-installer-lappli-avec-sidestore).

| Variable | Rôle | Si absente | Règle vérifiée au prebuild |
| --- | --- | --- | --- |
| `HIPPO_API_URL` | URL du serveur | `http://127.0.0.1:8080` (backend local) ; vide vaut absente | `https`, ou `http` sur `127.0.0.1` ou `localhost` seulement (simulateur) ; ni espace ni caractère de contrôle ; slashs finaux retirés |
| `HIPPO_API_TOKEN` | token d'API (`Authorization: Bearer`) | le prebuild échoue | 32 caractères au moins, seulement `A-Z a-z 0-9 - . _ ~ + / =` |
| `HIPPO_APPLE_TEAM_ID` | `ios.appleTeamId`, pour un build signé | avertissement de `@bacons/apple-targets` au prebuild, sans effet sur un build non signé | aucune ; jamais commité |

- **Appli** : `app.config.ts` lit les variables et les expose dans `extra`, lu par `src/config.ts`. Le `Info.plist` de l'appli reçoit `NSAllowsLocalNetworking` seulement quand l'URL est en `http`.
- **Extension** : le plugin local `app/plugins/with-share-config.js` (CommonJS, `expo/config-plugins`, enregistré après `@bacons/apple-targets`) vérifie les variables puis écrit `app/targets/share/BuildConfig.generated.swift` (`BuildConfig.serverURL`, `BuildConfig.apiToken`). Ce fichier contient le token : il est ignoré par git et ne s'édite jamais.
- **Une seule règle d'URL** : `app.config.ts` utilise `resolveApiUrl` du plugin, si bien que l'appli et l'extension reçoivent la même URL.
- **Quand le plugin vérifie** : seulement à `expo prebuild`. Évaluer la configuration (`expo config`, `expo-doctor`, jest) ne vérifie rien : la CI n'a pas ces variables.
- **Échecs du prebuild** : token absent ; token trop court ou avec un caractère hors liste ; URL invalide, avec un espace ou un caractère de contrôle ; URL `http` vers une autre adresse que `127.0.0.1` ou `localhost`. Le message nomme la variable et la règle, jamais la valeur.
- **Changer l'URL ou le token** demande `expo prebuild --clean` puis un build. Les deux cibles ci-dessous font les deux dans une seule commande, avec le même environnement : l'appli et l'extension ne divergent jamais. Le build depuis l'interface de Xcode n'est pas pris en charge : ses phases de build ne voient pas les variables du terminal, et l'appli embarquerait un token vide.
- Le token reste lisible dans l'appli et l'extension construites, comme dans le bundle JavaScript : accepté pour un usage personnel ([ADR-0016](../adr/0016-authentification-token.md), [ADR-0027](../adr/0027-depot-public.md)). Un `.ipa` ne se publie jamais.

| Cible | Ce qu'elle fait | Variables | Sortie |
| --- | --- | --- | --- |
| `make build-ios-sim` | `expo prebuild --clean -p ios`, puis `xcodebuild` Debug pour `generic/platform=iOS Simulator`, sans signature | `HIPPO_API_TOKEN` (n'importe quel token valide, par exemple `openssl rand -hex 32`) ; URL locale par défaut | `app/build/DerivedData/…/Hippo.app` |
| `make ipa` | refuse une `HIPPO_API_URL` qui n'est pas en `https` avant le prebuild ; `expo prebuild --clean -p ios` ; `xcodebuild archive` Release pour `generic/platform=iOS`, sans signature ; échoue si `PlugIns/HippoShare.appex` manque | `HIPPO_API_URL` en `https`, `HIPPO_API_TOKEN` | `app/build/Hippo.ipa` et `app/build/Hippo.ipa.zip` (pour AirDrop) |

Les deux scripts (`app/scripts/`) exportent `LANG=en_US.UTF-8` s'il n'est pas défini (CocoaPods refuse un autre encodage). Tout ce qu'ils produisent va dans `app/build/`, ignoré par git.

La CI ne construit pas la cible de l'extension : un change qui touche l'extension, `app.config.ts`, un plugin ou une dépendance native passe `make build-ios-sim` en local avant la PR.

## Fiches et templates

Comportement : [spec, « Fiche »](../spec-v1.md#fiche).

- Le format d'une fiche vient de son schéma (`docs/prompt/schemas/fiches/`) ; le template l'affiche, il ne l'interprète pas.
- Un template par type de contenu, plus `generic` pour les types proposés ou sans template ([ADR-0011](../adr/0011-types-de-contenu-et-templates.md)). Un template doit savoir afficher toutes les versions de schéma encore présentes en base.
- **Huit templates, un repli** (changes `item-fiche` et `fiche-templates`, 7 décembre 2026) : `TechArticleTemplate`, `TutorialTemplate`, `GenericTemplate`, `TipTemplate`, `RecipeTemplate`, `PlaceTemplate`, `ResourceTemplate`, `NoteTemplate`, choisis par `templateFor` (pur), qui n'accepte une fiche que si une garde de structure la reconnaît comme la version 1 du schéma de son template ; toute autre fiche (un template inconnu, une fiche illisible) passe par `FallbackTemplate`, qui montre chaque texte et chaque nombre dans l'ordre de la fiche, sans rien cacher (RG-41). Un template ajouté prend sa garde dans `templateFor` et son test de rendu. Les gardes ne revérifient ni longueurs, ni motifs d'URL : le serveur a validé la fiche contre son schéma.
- Un membre de type `text` du schéma (`_common.schema.json`) passe par `FicheText` ; toute autre chaîne (nom, quantité, ville, prix…) s'affiche telle quelle. Les briques communes sont dans `templates/` : `SectionTitle`, `Part` (un titre et son contenu), `TextList` et sa ligne `BulletRow`, `NumberedList` et `StepNumber`, `WarningList`, `LeadBox` (l'encadré de tête : TL;DR, « Astuce », « L'idée »), `Facts` (lignes libellé/valeur et tuiles), `FicheLink`, `FicheSection`, `Ingredients`.
- **État d'un template** : seules les coches des ingrédients d'une recette, en mémoire dans `RecipeTemplate`, partagées avec le mode « Pas à pas » (`CookingMode`, un `Modal` enfant, pas une route) ; jamais écrites dans la copie, la file ni le serveur. **Écran allumé** : la paire `activateKeepAwakeAsync` / `deactivateKeepAwake` d'`expo-keep-awake`, avec le tag `hippo-cooking`, seulement dans `CookingMode`, pilotée par `visible` : activée à l'ouverture, relâchée à la fermeture et au démontage (la `Modal` d'iOS garde son contenu monté jusqu'à la fin de son animation).
- Le texte d'une fiche passe par `FicheText` (`**gras**` et `` `code` `` sans leurs marques, `inlineText.ts` pur) ; ses morceaux sont des fragments d'un seul `ThemedText`, qui suivent donc la taille du texte.
- Code recopié tel quel, police à chasse fixe du thème (`theme.fonts.mono`, `ThemedText mono`), défilement latéral, sélectionnable et copiable (`CodeBlock`, `expo-clipboard`), **coloré** par `prismjs` : `features/fiche/code/prismLanguages.ts` est le seul fichier qui l'importe (le cœur puis les langages, dans l'ordre de leurs dépendances ; un langage ajouté s'y déclare, avec ses alias dans `grammarFor`) ; `highlight.ts` (pur) découpe le code en morceaux colorés dont la concaténation est le code exact ; les six couleurs (`codeColours.ts`, clair et sombre, contraste ≥ 4,5:1 testé) sont hors de `tokens.json`, partagé avec l'extension. « Copier » copie toujours le code stocké. Versions en badges ; mentions « contenu partiel » et « contenu tronqué » visibles (RG-37, RG-24) ; une fiche trop longue n'arrive jamais dans l'appli, l'élément est en échec avec sa raison (RG-36).
- **Images** : `Image` de React Native, source `/api/assets/{id}` avec l'en-tête `Authorization` du token de `readConfig()` et `cache: 'force-cache'` (`imageSource.ts`) ; elles restent dans le cache d'URL du système (`Library/Caches`), sans librairie ni copie à nous (ADR-0018 : images à la demande). Le token n'est jamais écrit dans un log.
- La fiche n'est jamais éditable (RG-44) ; l'original est à un geste (RG-45).
- Chaque template a un test de rendu sur l'exemple de son type ([testing.md](testing.md)).

## Interface

- **Textes en français**, vocabulaire du [glossaire](../glossary.md) (élément, fiche, épingle, revue, À trier ; jamais « favori », « article », « dossier »).
- Thèmes clair et sombre, qui suivent l'apparence d'iOS (clair quand iOS n'en donne aucune), sauf si Réglages force « Clair » ou « Sombre » (change `settings`, 7 décembre 2026). Le choix est un contexte React au-dessus d'iOS (`ui/theme/themeChoice.tsx`) : `useTheme()` appelle toujours `useColorScheme()`, puis prend le thème forcé s'il y en a un ; écrans, thème de navigation et `categoryColour` suivent d'un coup. Le même choix est donné à iOS par `Appearance.setColorScheme` (`unspecified` pour « Automatique »), pour ce qu'iOS dessine lui-même : barres natives, feuilles, alertes, feuille de partage, `StatusBar`. Le `_layout.tsx` racine lit le choix gardé avant de dessiner quoi que ce soit (`RootLayout`, puis `RootStack`) : le premier écran est dans son thème ; une valeur illisible vaut « Automatique ».
- Couleurs, tailles et espacements uniquement depuis le thème (`src/ui/theme`, `useTheme()`) ; deux exceptions : la [couleur d'une catégorie](#couleurs-de-catégorie), et la palette des catégories (`ui/categoryPalette.ts`, seul endroit où elle est écrite). `src/ui/theme/tokens.json` est la seule source des couleurs : l'appli le lit, et la configuration de la cible de l'extension en tire ses couleurs (un test jest vérifie qu'elles sont identiques).
- La taille du texte suit le réglage iOS (Dynamic Type) : tout texte passe par `ThemedText` ; jamais `allowFontScaling={false}` ni `maxFontSizeMultiplier`. Un écran défile plutôt que de couper son texte (`Screen`). Exceptions (la première du 3 décembre 2026). Le titre d'une carte est coupé à trois lignes aux tailles standard, jamais aux tailles d'accessibilité ; son libellé d'accessibilité porte le titre entier. Le seuil des tailles d'accessibilité est dans `ui/textScale` (`useAccessibilityTextSize`) : une rangée de boutons de même largeur (`ui/Button`, `fill`) n'y passe à la ligne qu'au-delà (change `review`). Une ligne du bloc « À envoyer » est coupée à deux lignes de la même façon (change `app-capture`). Le choix segmenté de Réglages et de la feuille de capture (`ui/ChoiceSegment`) passe aussi en colonne dès qu'un libellé prendrait deux lignes (« Automatique » au-dessus de « Grand »), jusqu'au changement de taille suivant : un libellé n'est jamais coupé (change `settings`). Les textes des barres natives sont dessinés par iOS. Un bouton que l'appli dessine dans une barre native (`ui/HeaderButton`), qui ne grandit pas, garde une icône à taille fixe et réduit son texte pour y tenir (`adjustsFontSizeToFit`), sur 30 % de la largeur au plus (45 % pour un bouton de retour) : plus large, iOS replie le bouton de droite dans un « … » qui n'ouvre rien (change `app-capture`).
- **Retrait d'une ligne de catégorie** : une seule fonction, le hook `useIndentation(depth)` (`ui/indentation`), pris par `ExploreRow`, `ChoiceRow` et `OptionRow` (propriété `depth`). Un pas par niveau, jusqu'au cinquième : `spacing.xl`, ou `spacing.sm` aux tailles d'accessibilité (`ui/textScale`), où un pas plus grand coupe les mots en deux (change `category-levels`). Ce que VoiceOver lit de sa place (« dans Tech › Dev ») vient aussi d'une seule fonction, `placeLabel` (`features/classification/names.ts`).
- **Icônes** : `ui/Icon`, seul importateur d'`expo-symbols` (SF Symbols). `expo-symbols` exige `expo-font` comme dépendance déclarée (`expo-doctor`, contrôle des dépendances pairs) : elle est dans `package.json` sans être importée (4 décembre 2026). `src/sf-symbols.d.ts` limite le type des noms de symboles à ceux d'iOS 16.4, le minimum de l'appli : un nom qu'iOS ne connaît pas ne dessine rien, et `tsc` le refuse (change `category-icons`, 16 décembre 2026). À monter avec ce minimum.
- **Dates** : `ui/dates.ts`, pur, avec un « maintenant » injecté ; formes françaises par **jour calendaire local** (« hier » est le jour d'avant, pas 24 heures). `useNow` se relit à minuit et au retour au premier plan ; l'absence de minuterie (ADR-0018) ne vaut que pour la synchronisation.
- Accessibilité : `accessibilityLabel` sur tout contrôle sans texte visible, `accessibilityRole`, cibles d'au moins 44 points, contraste suffisant dans les deux thèmes.
- Les écrans sont maquettés et validés avant d'être codés ; finition avec les skills de design ([agent-toolbox.md](agent-toolbox.md)).

### Couleurs de catégorie

La couleur d'une catégorie vient du serveur (RG-59) et peut être n'importe laquelle. Contrastes calculés le 3 décembre 2026 (change `library`) : elle n'est jamais sûre pour un texte.

- **Palette** (choisie par Ghislain le 7 décembre 2026, change `app-category-palette`) : neuf paires clair → sombre, une pour chacune des neuf catégories de départ qui portent une couleur, dans `ui/categoryPalette.ts` ; le serveur ne garde que la couleur claire, seule envoyée par les pastilles « Couleur ». Claire ≥ 4,6:1 sur `surface` clair, sombre ≈ 7:1 sur `surface` sombre.

  | Catégorie de départ | Pastille | Clair | Sombre |
  | --- | --- | --- | --- |
  | Tech (dont hérite Dev) | Bleu | `#3F71D3` | `#7BA7F8` |
  | IA | Violet | `#895FC9` | `#B797EF` |
  | Infra & DevOps | Bleu canard | `#088187` | `#0DB9C0` |
  | Actus (avant le 16 décembre 2026 : Actu tech) | Ardoise | `#667789` | `#9AA8B8` |
  | Maison & quotidien | Ocre | `#946F04` | `#CCA13A` |
  | Cuisine | Orange | `#BC5805` | `#EA915D` |
  | Plantes | Vert | `#32851B` | `#76B668` |
  | Jeux vidéo | Orchidée | `#AD52A7` | `#D98DD2` |
  | Voyages & sorties | Corail | `#C64955` | `#F1888D` |

- **Une seule fonction** dessine une couleur de catégorie, pastilles comprises : `categoryColour` (`ui/colour.ts`). Pas `#RRGGBB` : la couleur `accent` du thème. Thème clair : la couleur telle quelle. Thème sombre : la couleur sombre de sa paire (casse ignorée) ; hors palette, la couleur mêlée de blanc par pas de 5 %, au plus petit pas qui atteint 4,5:1 sur `surface` sombre (`#3A5BC7` devient `#6B84D5`).
- **Décorative** : elle teinte l'[icône de la catégorie](#icône-dune-catégorie) ; le nom ou le chemin de la catégorie est toujours écrit.
- **Fond teinté à 12 % au plus** sur `surface` : `textMuted` et `accent` y gardent au moins 4,54:1, quelle que soit la couleur.
- **Badges** sur `surface` avec une bordure : sur leur propre teinte à 15 %, ils passent sous 4,5:1 en clair.
- **Progression** écrite (« 45 % ») à côté d'une barre à rail visible.
- **Élément lu** : `textMuted`, jamais `opacity`.

### Icône d'une catégorie

Change `category-icons` (RG-130, 16 décembre 2026). `ui/CategoryIcon` est le **seul** dessin d'une catégorie, dans la couleur de `categoryColour`. Purement décoratif : VoiceOver ne le lit pas.

| Forme | Où | Dessin |
| --- | --- | --- |
| Carré | une racine, dans une liste (`depth` 0) : Explorer, « Corriger », filtre, « Fusionner dans… » | symbole `body`, dans un carré teinté à 12 % (`tint`), `radius.tile`, marge `spacing.xs` |
| Nue | une sous-catégorie, dans ces listes (`depth` de 1 et plus) | symbole `callout` |
| À côté d'un chemin | carte, fiche, revue, « Échecs » (sans `depth`) | symbole `caption` |

- **Tailles d'accessibilité** : plus de carré, et `caption` partout, qui grandit encore avec le texte ; un carré de 60 points couperait les noms en deux.
- **Contraste** sur sa propre teinte, pour les neuf paires de la palette : 3,95:1 au moins en clair, 5,70:1 en sombre (3:1 vérifié par un test).
- **Clés** : `ui/categoryIcons.ts` associe chaque clé du contrat (`CategoryIcon`) à son nom français, lu dans le sélecteur, et à son symbole ; l'ordre est celui du contrat et du sélecteur. `symbolOf` rend le dossier pour une clé inconnue, envoyée par un serveur plus récent.
- **Ajouter une icône** : la clé dans `api/openapi.yaml`, `make generate`, puis sa ligne dans `CATEGORY_ICONS`, sans quoi `tsc` échoue. Le symbole existe sur iOS 16.4. Une clé n'est jamais retirée ni renommée.

## TypeScript et style

- `strict` activé ; pas d'`any`, pas de `@ts-ignore` ni d'`eslint-disable` sans commentaire qui donne la raison.
- ESLint (`eslint-config-expo`) et Prettier ; le hook formate après chaque édition.
- Composants en fonctions, nommés en PascalCase, un composant exporté par fichier ; hooks préfixés `use`.
- Identifiants et commentaires en anglais.

## Code généré

`src/api/schema.gen.ts` est produit par `make generate` depuis `api/openapi.yaml`, par openapi-typescript installé dans `api/` (il exige TypeScript 5, l'appli est en TypeScript 6). Le hook refuse son édition ; la CI vérifie qu'il est à jour.

## Dépendances

- Toujours `npx expo install <paquet>` (pas `npm install`) : il choisit la version compatible avec le SDK. Une dépendance nouvelle se demande à Ghislain (`docs/dev/workflow.md`).
- Expo change à chaque SDK : avant d'écrire du code qui touche une API Expo ou React Native, lire la doc **de la version installée** (`https://docs.expo.dev/versions/v58.0.0/`), et la doc embarquée des librairies (`node_modules/<lib>/README.md`, `docs/`), plutôt que sa mémoire.
- **Aucun import d'un paquet transitif** : `expo-glass-effect`, `react-native-reanimated`, `react-native-gesture-handler` et `react-native-worklets` ne sont dans `node_modules` que par `expo-router`. ESLint (`no-restricted-imports`) les refuse tant qu'ils ne sont pas des dépendances déclarées ; `expo-symbols` n'est permis que dans `ui/Icon` (change `library`, 3 décembre 2026). De même, `prismjs` n'est permis que dans `features/fiche/code/prismLanguages.ts` (change `fiche-templates`, 7 décembre 2026) : l'ordre de ses imports compte (le cœur pose `global.Prism`, que lisent les langages).
- **Deux importateurs d'`expo-sqlite`, trois d'`expo-file-system`** (change `settings`, 7 décembre 2026, dépendance acceptée par Ghislain), tenus par ESLint dans chaque bloc `no-restricted-imports` (un bloc remplace la règle du précédent : chaque liste est complète). `features/offline/db/expoCacheDb.ts` ouvre la copie ; `features/settings/themeChoiceStore.ts` n'importe que `expo-sqlite/kv-store`, API asynchrone seulement, pour garder le thème choisi dans `hippo-settings.db`. Ce fichier est à part de la copie, pour qu'effacer ou remplacer la copie garde le choix, et dans le dossier par défaut d'`expo-sqlite` (`Documents/SQLite`), donc dans les sauvegardes de l'iPhone : il ne tient qu'une préférence, aucune donnée d'élément (RG-92 porte sur la copie). `expo-file-system` n'est permis que dans `api/download.ts` (téléchargement de l'export), `api/upload.ts` (envoi d'une image) et `features/offline/queue/captureFiles.ts` (images des captures), ces deux-là depuis le change `app-capture`.
- **`expo-image-picker`** (change `app-capture`, dépendance acceptée par Ghislain le 8 décembre 2026) : le sélecteur de photos d'iOS, sans demande d'accès. Son plugin est listé dans `app.config.ts` avec ses trois permissions à `false` ; il ne faut pas l'en retirer : Expo l'applique de lui-même, et le `Info.plist` déclarerait alors l'usage des photos, de l'appareil photo et du micro.
- Pas d'EAS : l'appli se compile sur le Mac et s'installe avec SideStore (ADR-0013).
- **`@bacons/apple-targets` est épinglé à `5.0.0` exactement** ([ADR-0036](../adr/0036-extension-de-partage-swift.md)) : il réécrit le projet Xcode à chaque prebuild. Le monter de version est un change délibéré, avec `make build-ios-sim` et la vérification de l'override ci-dessous. Il apporte un module natif, `ExtensionStorage`, inutilisé.
- **Override `@xmldom/xmldom`** (décidé par Ghislain le 13 novembre 2026) : `@bacons/apple-targets` 5.0.0 tire `@bacons/xcode`, dont `@expo/plist` épingle `@xmldom/xmldom` `~0.7.0`, touché par une faille haute (`npm audit`, avis jusqu'à 0.8.14). `app/package.json` force la version corrigée sur cette seule branche : `"overrides": { "@bacons/xcode": { "@xmldom/xmldom": "0.8.15" } }`, pour ne pas faire descendre la 0.9 utilisée ailleurs. Seul `DOMParser.parseFromString` sert, inchangé en 0.8 ; le prebuild lit `share/Info.plist` correctement avec. **Retirer l'override** quand `@bacons/apple-targets` dépend lui-même d'une version corrigée. Les alertes modérées restantes viennent d'outils du prebuild, rien n'est embarqué dans l'appli.

## Development build

L'appli ne tourne pas dans Expo Go (l'extension de partage l'exige, ADR-0012). `npx expo run:ios` compile le development build (Xcode requis), puis `make app` lance le serveur de développement. Les dossiers natifs `ios/` et `android/` sont générés (`expo prebuild`) et ne sont pas versionnés. Tout prebuild exige `HIPPO_API_TOKEN` ([Configuration au build](#configuration-au-build)).

## Swift de l'extension

L'extension de partage est en Swift et SwiftUI ; sa cible Xcode est générée par `@bacons/apple-targets` à chaque prebuild ([ADR-0036](../adr/0036-extension-de-partage-swift.md)). Son comportement : [spec, « Application mobile »](../spec-v1.md#application-mobile).

```
app/targets/
├── Package.swift          paquet SwiftPM : bibliothèque ShareCore (share/Core) et tests ShareCoreTests
├── .swift-format          règles de swift format, versionnées
├── share/                 la cible HippoShare : tout le dossier est compilé dans l'extension
│   ├── expo-target.config.js, Info.plist   configuration de la cible, règles d'activation
│   ├── ShareViewController, ShareModel, ShareView, AttachmentLoader, CaptureSender   UIKit, SwiftUI, réseau
│   └── Core/              logique pure
└── ShareCoreTests/        tests swift test, hors de la cible
```

### Disposition

- **Tout `share/` est la cible** : `@bacons/apple-targets` y compile chaque fichier, récursivement, sauf `Info.plist` et `expo-target.config.js`. Aucun `Package.swift`, aucun test, aucun import de `XCTest` ou `Testing` sous `share/` : il serait compilé dans l'extension.
- **`share/Core/` est compilé deux fois** : dans l'extension, dans le même module que le reste (aucun `import ShareCore`), et par SwiftPM comme bibliothèque `ShareCore`, que les tests importent par `@testable import ShareCore`. SwiftPM refuse des sources hors de la racine du paquet : c'est pourquoi `Package.swift` est dans `app/targets/`.
- **`Core` ne dépend que de Foundation, UniformTypeIdentifiers et ImageIO**. Il porte toute décision : forme de la capture, choix du format d'image, contrôles de taille, corps des requêtes, identifiant de capture, classement des réponses, transitions de la feuille et textes français des écrans.
- **La couche UIKit et SwiftUI** (`ShareViewController`, `ShareModel`, `ShareView`, `AttachmentLoader`, `CaptureSender`) charge, affiche et envoie, sans décider. Compilée par la cible seule, elle se vérifie par `make build-ios-sim` et la QA sur l'iPhone.
- **Deux modes de langage** : la cible est générée en Swift 5 (`SWIFT_VERSION = 5.0`), SwiftPM compile `Core` en Swift 6. `Core` compile sans avertissement dans les deux.
- **Aucune bibliothèque Swift** : l'identifiant de capture (ULID, [ADR-0035](../adr/0035-contrat-identifiants-et-synchronisation.md)) est écrit à la main. Pas de client généré : les deux formes de requête (JSON, multipart) sont écrites à la main, et des tests comparent leurs membres au contrat (`api/openapi.bundled.gen.json`).
- **`Info.plist` versionné et statique** : il porte les règles d'activation ; le prebuild ne le réécrit jamais ; un test le lit.
- **Aucun App Group, aucun `entitlements`** dans `expo-target.config.js` ([ADR-0013](../adr/0013-distribution-ios-gratuite.md), [ADR-0014](../adr/0014-extension-de-partage-autonome.md)). L'extension ne stocke rien : session réseau éphémère, fichiers temporaires supprimés à la fermeture de la feuille.
- **Couleurs et textes** : les couleurs viennent de `tokens.json` ([Interface](#interface)), écrites en jeux de couleurs au prebuild et lues par `Color("success")` ; les textes utilisent les styles de SwiftUI (`.body`, `.headline`), qui suivent Dynamic Type.

### Aucun log

L'extension n'écrit aucun log : ni `print`, ni `os_log`, ni `Logger`, aucun écran de mesure. Un échec se dit à l'écran. `make lint-swift` ne le vérifie pas : la relecture le fait (`git grep -nE 'print\(|os_log|Logger' app/targets/share` doit être vide).

### Format et tests

- **Format** : `swift format`, fourni avec Xcode (aucun paquet). Ses règles sont dans `app/targets/.swift-format`, configuration complète figée (2 espaces, 100 colonnes) pour ne pas bouger avec Xcode. `make lint-swift` (strict) lit les fichiers `.swift` que git n'ignore pas, suivis ou nouveaux ; `make format-swift` les formate. Le hook lefthook de pre-commit lint les fichiers indexés.
- **Tests** : `make test-swift` (`swift test`, Swift Testing) dans `ShareCoreTests/`. Chaque scénario de la spec `share-extension` a son test. Les images sont générées par le test, sans fichier binaire.
- `make check-swift` (lint et tests) fait partie de `make check`. En CI, le job `swift` tourne sur un runner macOS, quand `app/targets/` ou `api/` change ([testing.md](testing.md#ce-qui-bloque-en-ci)).

### Fichiers générés, ignorés par git

| Chemin | Produit par | Contenu |
| --- | --- | --- |
| `app/targets/share/BuildConfig.generated.swift` | `with-share-config.js`, au prebuild | URL du serveur et **token** |
| `app/targets/share/Assets.xcassets/` | `@bacons/apple-targets`, au prebuild | jeux de couleurs tirés de `tokens.json` |
| `app/targets/.build/`, `app/targets/.swiftpm/` | SwiftPM | build des tests |
| `app/ios/`, `app/build/` | prebuild, scripts de build | projet Xcode, `.app`, `.ipa` |
