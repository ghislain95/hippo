# ADR-0049 — Widget de l'édition autonome, sans App Group

- **Statut** : Accepté
- **Date** : 2026-12-19

## Contexte

Ghislain veut voir l'édition du matin sur l'écran d'accueil de l'iPhone (RG-136). Un widget iOS est une extension : il tourne dans son propre processus, sans l'appli, et lit d'habitude ce que l'appli lui laisse dans un **App Group**. Or l'appli est signée avec un compte Apple gratuit et installée par SideStore (ADR-0013), qui ne gèrent pas les App Groups de façon fiable : SideStore réécrit les identifiants avec celui de l'équipe. L'extension de partage s'en passe déjà en parlant elle-même au serveur (ADR-0014, ADR-0036).

Constaté le 2026-12-19 : `@bacons/apple-targets` 5.0.0, déjà dépendance, génère une cible widget, sans droit tant qu'on ne lui en donne pas ; son module `ExtensionStorage`, déjà lié à l'appli, permet à l'appli de demander à iOS de redessiner le widget (`reloadWidget`), sans App Group. Les éditions se lisent par deux routes existantes (`GET /api/editions`, `GET /api/editions/{date}`) et ne tiennent que des articles publics.

## Décision

- Le widget est une **extension Swift et SwiftUI autonome**, générée par `@bacons/apple-targets` depuis `app/targets/widget/`, sur le modèle de l'extension de partage (ADR-0036) : **aucun droit** (pas d'App Group, pas de trousseau partagé).
- Il **lit le serveur lui-même**, par Tailscale, avec l'URL et le token injectés au build, les mêmes que ceux de l'appli et de l'extension de partage (ADR-0014, ADR-0016). Il ne lit que les éditions.
- Il garde sa dernière réponse dans **son propre conteneur** et la montre, avec son âge, quand le serveur est injoignable. Rien ne passe entre l'appli et le widget, sauf la demande de redessin.
- L'appli demande ce redessin par `ExtensionStorage.reloadWidget` quand elle passe en arrière-plan.
- Sa logique pure vit dans `app/targets/widget/Core`, testée par `swift test`, comme `share/Core`.

## Conséquences

- Aucune dépendance nouvelle, aucun changement du serveur ni du contrat.
- Le widget ne voit que ce que le serveur sait : un geste fait sans réseau n'y paraît qu'une fois envoyé.
- Il dépend de Tailscale comme l'extension : coupé (rafraîchissement de SideStore), il montre le dernier état reçu.
- WidgetKit décide du rythme réel des mises à jour ; le widget en demande une toutes les 30 minutes le matin, toutes les 2 heures ensuite.
- Le token est dans un troisième binaire du même `.ipa` : exposition inchangée (ADR-0016, ADR-0027).
- Un App ID de plus à la première installation : trois par installation au lieu de deux (runbook iOS).
- Montrer « À lire » demandera une route légère et une règle sur les éléments privés affichés sur l'écran d'accueil : ce n'est pas couvert ici.

## Alternatives écartées

- **App Group partagé avec l'appli** (le widget lit la copie locale) : contredit ADR-0013 et ADR-0014 ; peu fiable avec le compte gratuit et SideStore.
- **Compte Apple payant** (99 $ par an), pour des App Groups fiables : refusé pour l'instant (ADR-0013).
- **Trousseau partagé** pour passer les données : demande un droit que SideStore réécrit, écarté par ADR-0036.
- **Widget qui lit la synchronisation complète** (`/api/sync`) pour « À lire » : trop lourd pour la mémoire d'un widget, et elle contient les éléments privés.
