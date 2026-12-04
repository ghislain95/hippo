# Mockups

Validated by Ghislain on 2026-12-03 (E5 rule: screens are mocked up and validated before they are coded). The user-facing texts are in French and part of the validation; layout details are indicative. Cards: solid surface, radius 16; glass comes from the native bars. Category colours were illustrative. Texts marked *(session)* were not in the mockups and were chosen here.

| # | Screen | Content |
| --- | --- | --- |
| A1 | Aujourd'hui, full (final form) | Date « Jeudi 3 décembre »; large title « Aujourd'hui »; sync line « À jour »; block « Revue de la nuit » (E4-06, E5-06, not in this change); « Reprendre la lecture »: tinted card with title, category path · type · « encore ~6 min », progress bar; « À lire » with « Tout voir (38) » and cards |
| A2 | Aujourd'hui, this change | A1 without the review block |
| A3 | Aujourd'hui, empty | « Rien à lire »; « Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit. » |
| A4 | Aujourd'hui, offline | A2 with the sync line « Hors ligne · copie d'hier, 18:04 » |
| A5 | First sync | Sync line « Synchronisation… 150 éléments »; « Première synchronisation »; « Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne. » |
| B1 | Bibliothèque | Large title; sync line; native search « Rechercher »; chips Épinglés, À lire, En cours, *(session: Lu,)* À trier, Type, Catégorie, Tags; cards newest first |
| B2 | Bibliothèque, dark, scrolled | Inline title; card in progress with thin bar and « 45 % »; read card muted with « Lu ✓ »; « Échec » and « À trier » badges |
| B3 | Search and filters, offline | Active filters as filled chips with ✕; banner « Hors ligne · résultats depuis la copie locale, synchronisée hier à 18:04 »; « 2 résultats »; searched words marked in titles |
| B4 | Filter sheet | « Effacer » · « Catégorie » · « OK »; tree with dots and counts; a category includes its subcategories; Type and Tags have the same sheet, several tags all required, one type, one category |
| B5 | First launch | A5's content; without network: « Serveur injoignable », « Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie. », « Réessayer » |
| B6 | Other states | « Resynchronisation complète… » with « La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier. »; « Aucun résultat », « Aucun élément ne contient tous ces mots avec ces filtres. », « Retirer les filtres »; « Bibliothèque vide » with A3's text |
| C1, C2 | Explorer | Change `explore` |
| D1 | Capture | E5-05, indicative |
| D2 | Réglages, minimal | « Réglages » · « OK »; « Serveur joignable »; « Dernière synchro »; « Éléments sur l'iPhone »; « Version »; « Synchroniser maintenant » |
| D3 | An item, until the fiche | Category path, title, site · type · reading time, « Note de capture », « Ouvrir l'original », « La fiche arrive avec la prochaine version. » |

Sync line, other states *(session)*: « Accès refusé : reconstruis l'appli » (token refused), « Synchronisation en échec » (failed), « Copie locale indisponible » (unavailable); nothing before the copy is opened. Other *(session)* texts are in the specs: the full-screen states without any copy, the three reasons of « Aucun résultat », « Cet élément n'est plus dans ta bibliothèque. », « Impossible d'ouvrir l'original. ». Réglages: « Jamais », « à l'instant », « il y a 2 min », « à 18:04 », « hier à 18:04 », « le 28 novembre à 18:04 », « – ». Unknown link: « Page introuvable. », « Aller à Aujourd'hui ». VoiceOver hints: « Retire ce filtre », « Ouvre la liste des choix ». All to be confirmed at the grouped QA.

Decided on 2026-12-03 with the mockups (« Oui, tout en A »): Explorer shown only with its content; ＋ absent until E5-05; Réglages minimal; review block absent until E5-06; a card opens D3; « À lire » holds the items that have a fiche, newest first, five at most; `library` then `explore`; `expo-symbols`.
