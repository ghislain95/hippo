# app/ — appli Expo

Appli iPhone de capture et de lecture, Expo + React Native + TypeScript strict, development build ([ADR-0012](../docs/adr/0012-appli-expo.md)). Conventions complètes : [`docs/dev/conventions-app.md`](../docs/dev/conventions-app.md). Tests : [`docs/dev/testing.md`](../docs/dev/testing.md).

## Règles critiques

- Tout HTTP passe par `src/api/client.ts` (openapi-fetch), sauf le téléchargement natif de l'export, dans `src/api/download.ts` seul (archive supprimée après la feuille de partage et au lancement), et l'envoi natif d'une image capturée, dans `src/api/upload.ts` seul ; `src/api/schema.gen.ts` ne s'édite jamais (`make generate`). Détail : [conventions, « Données »](../docs/dev/conventions-app.md#données).
- État serveur dans TanStack Query ; configuration (URL, token) injectée au build par `app.config.ts`, jamais en dur.
- Copie locale (`src/features/offline/`) : les écrans la lisent par TanStack Query (clés `['offline', …]`) ; seul `db/expoCacheDb.ts` ouvre la copie avec `expo-sqlite` (l'autre importateur est `features/settings/deviceSettings.ts`, `expo-sqlite/kv-store`, pour les réglages propres à l'iPhone : le thème choisi et la notification du matin), jamais son API synchrone ; un seul écrivain ; base dans `Library/Caches`, hors sauvegarde ; aucun log ; tests sur `node:sqlite`, jamais de mock. Détail : [conventions, « Copie locale »](../docs/dev/conventions-app.md#copie-locale).
- Écritures de gestion (`src/features/classification/`) : en ligne seulement, sans file ni nouvel essai, une à la fois, suivies d'une synchronisation ; elles n'écrivent jamais la copie ; aucun log ; `ui/ContextMenu` est le seul utilisateur de `Link.Menu`. Détail : [conventions, « Écritures de gestion »](../docs/dev/conventions-app.md#écritures-de-gestion).
- Seul `src/features/offline/` écrit la copie : `items.item` par la synchronisation seulement, le reste par la superposition des écritures en attente ([conventions, « Copie locale »](../docs/dev/conventions-app.md#copie-locale)). Les écritures d'un élément (RG-102) passent toujours par `useItemWrites` et la file ; retry, analyse, suppression, retrait d'un lien, du complément web ou d'une réponse à la note, jamais (`useFicheActions`, `useItemDeletion`, `useRemoval`) ; `FicheMenu` est le seul utilisateur de `Stack.Toolbar`. Détail : [conventions, « Écritures d'un élément »](../docs/dev/conventions-app.md#écritures-dun-élément).
- Une capture passe toujours par la file (`useCaptureActions`, `useCapturesToSend`), avec ou sans réseau, jamais par le client depuis un écran ; ses images vivent dans `queue/captureFiles.ts`, seul importateur d'`expo-file-system` avec `api/download.ts` et `api/upload.ts` ; aucun log. Détail : [conventions, « Copie locale »](../docs/dev/conventions-app.md#copie-locale).
- Éditions du matin (`src/features/edition/`) : lues et terminées par `features/offline/useEditions` seulement, jamais par le client depuis un écran ; une nouvelle se garde par `features/offline/useKept`, et l'état « gardée » se lit, il ne se stocke jamais ; aucun log. Détail : [conventions, « Copie locale »](../docs/dev/conventions-app.md#copie-locale).
- Ta veille (`src/features/news/`) : en ligne seulement, rien sur le disque, sans file, une écriture à la fois ; la requête `['news']` est relue après chaque changement ; aucun log. Seule exception, « Écartés ces 7 jours », lu dans la copie. Détail : [conventions, « Écritures de gestion »](../docs/dev/conventions-app.md#écritures-de-gestion).
- Une adresse reçue (élément, fiche, édition) ne s'ouvre hors de l'appli que si `isOpenable` (`ui/links`) l'accepte.
- Un écran lit la copie par `useCopyQuery` ; `openLibrary.ts` (`useOpenLibrary`, ou `useListOpening` pour une tuile qui grandit) est le seul chemin vers une liste de la Bibliothèque ; le premier enfant d'un écran est sa vue qui défile. Détail : [conventions, « Routes et navigation »](../docs/dev/conventions-app.md#routes-et-navigation).
- Mouvement (ADR-0051) : courbes, durées et briques dans `src/ui/motion/` seulement ; `ui/motion/Pressable` pour ce qui ouvre quelque chose, celui de React Native pour ce qu'on coche ou déplie (exceptions : une ligne des rayons, `ShelfRow`, qui se déplie mais ouvre aussi une liste, et la bouteille à la mer, `BottlePress`) ; `ui/useReducedMotion`, seule source du mouvement réduit. Changer la version de Reanimated, Worklets ou Gesture Handler demande de recompiler l'appli. Détail : [conventions, « Interface »](../docs/dev/conventions-app.md#interface).
- Barres du bas (ADR-0057) : un écran où on lit ou trie appelle `useWithoutTabs(useSeen())` et mesure son bas avec `useBottomInset` (`ui/tabBar`), jamais `useSafeAreaInsets` ; ce qui y flotte passe par `FloatingBar` et `PageFade` (`ui/glass/`), jamais une bande opaque ; aucune opacité sur le verre ni autour. Détail : [conventions, « Interface »](../docs/dev/conventions-app.md#interface).
- Aucun import d'un paquet transitif ; `ui/Icon` est le seul importateur d'`expo-symbols`, `ui/glass/Glass` celui d'`expo-glass-effect` ([conventions, « Dépendances »](../docs/dev/conventions-app.md#dépendances)).
- Notification du matin (`src/features/notification/`, RG-135) : locale seulement, jamais de push ni d'entitlement APNs ; `notifier.ts` est le seul importateur d'`expo-notifications`, `backgroundTask.ts` le seul d'`expo-background-task` et d'`expo-task-manager` ; la tâche de fond est définie par l'entrée `index.ts`, avant `expo-router/entry` ; aucun titre dans une notification ; aucun log. Détail : [conventions, « Dépendances »](../docs/dev/conventions-app.md#dépendances).
- Écran de lancement (`src/features/launch/`) : `launchScreen.ts` est le seul importateur d'`expo-splash-screen` ; `holdAtStart` reste le premier import d'`index.ts`, et la limite de 4 s part avant tout le reste ; il n'attend que la copie, jamais le serveur. Détail : [conventions, « Dépendances »](../docs/dev/conventions-app.md#dépendances).
- Textes de l'interface en français, vocabulaire du glossaire ; identifiants en anglais.
- Pas d'`any`, de `@ts-ignore` ni d'`eslint-disable` sans raison écrite.
- Un titre (écran, fiche, section, message, événement de l'édition, élément sur sa grande image) s'écrit avec `ui/Title`, en Instrument Serif ; tout autre texte, titre d'un élément sur une ligne compris, avec `ui/ThemedText`. Couleur d'une catégorie : `categoryColour` pour une marque, `categoryFill` pour un fond plein, jamais la valeur gardée. Détail : [conventions, « Interface »](../docs/dev/conventions-app.md#interface).
- Couleurs et tailles depuis le thème ; accessibilité (labels, Dynamic Type, contraste) ; écrans maquettés avant d'être codés.
- Un test de rendu par template de fiche, sur l'exemple de son type.
- Gestionnaire de paquets : **npm** (`package-lock.json`) ; ajouter une dépendance par `npx expo install <paquet>`, jamais `npm install` (versions compatibles avec le SDK).
- Expo change à chaque SDK : lire la doc de la version installée (`https://docs.expo.dev/versions/v58.0.0/`) et celle des librairies dans `node_modules/`, jamais de mémoire.
- Liste de courses (RG-109) : lue et changée seulement par `features/offline/useShoppingList.ts` ; une quantité ne se lit que dans `features/recipe/`.
- Routes dans `src/app/` (expo-router), rien d'autre dedans ; imports internes par l'alias `@/`.
- React Native Testing Library 14 : `render` est asynchrone (`await render(...)`).
- Extension de partage et widget de l'édition en Swift dans `targets/` : logique pure dans `targets/share/Core` et `targets/widget/Core`, testée par `swift test` ; rien d'autre que la cible sous `targets/share/` et `targets/widget/` ; aucun log ; aucun App Group. L'appli ne parle au widget que pour lui demander un redessin, par `ExtensionStorage.reloadWidget`, depuis `SyncProvider` seulement ; jamais `ExtensionStorage.set` ni `get`. Détail : [conventions, « Swift des extensions »](../docs/dev/conventions-app.md#swift-des-extensions).
- Tout prebuild exige `HIPPO_API_TOKEN` ; l'URL et le token sont écrits dans `targets/share/BuildConfig.generated.swift` et `targets/widget/BuildConfig.generated.swift`, ignorés par git, jamais édités ([configuration au build](../docs/dev/conventions-app.md#configuration-au-build)).

## Commandes (depuis la racine du dépôt)

```bash
make app                    # serveur Expo pour le development build
make check-app              # eslint + tsc --noEmit + jest + expo-doctor (doctor-app)
make test-app               # jest
make doctor-app             # expo-doctor, sans le contrôle des versions du SDK (dépend du registre du jour)
make doctor-app-versions    # expo-doctor complet : paquets alignés sur le SDK ? sinon npx expo install --fix
cd app && npx expo run:ios  # compile et installe le development build (Xcode requis)
make check-swift            # lint-swift + test-swift (logique pure des deux extensions)
make lint-swift             # swift format lint --strict (règles : app/targets/.swift-format)
make format-swift           # swift format en place
make test-swift             # swift test dans app/targets
make build-ios-sim          # prebuild --clean + build simulateur, non signé (HIPPO_API_TOKEN) ; la CI ne le fait pas
make ipa                    # app/build/Hippo.ipa pour SideStore (HIPPO_API_URL en https, HIPPO_API_TOKEN)
make install-iphone         # met main à jour, construit, signe avec Xcode et installe sur l'iPhone (sans SideStore)
```
