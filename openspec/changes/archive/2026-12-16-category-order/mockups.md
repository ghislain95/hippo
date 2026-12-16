# Mockups

Validated by Ghislain on 2026-12-15 and 2026-12-16 (direction A, « Organiser ses catégories librement »). Contents are invented. French texts are part of the validation; sizes are indicative and come from the theme when it has them. What is marked *(design)* was not on the mock-ups and was chosen in `design.md`.

## The heading « Catégories » on the shelves

« Catégories », then at its right « Tout replier » while a category is unfolded, and « Organiser », in accent.

## « Organiser »

Full screen, without the tab bar. Header: « Annuler » · « Organiser » · « Terminé », bold.

Below, muted: « Glisse une catégorie entre deux autres, ou sur une autre pour la mettre dedans. »

Then the categories on one surface, unfolded as on the shelves. A row, from the left: the icon (in its tinted square for a root, bare and smaller below), the name, « Proposée » for a proposal *(design)*, the number, the arrow when it has subcategories, then the handle: three short lines, muted, a target of 44 points. Touching a row folds or unfolds it.

**Dragging by the handle**

- The category and those below it stay in place, dimmed to 30 %.
- A copy of the row, icon and name, on a surface with a shadow, follows the finger.
- **Between two rows**: an accent line 3 points thick, starting where the level starts.
- **On a row**: an accent frame 2 points thick and a tint of the accent.
- The line and the frame are drawn above the copy *(design)*.
- A folded category unfolds after a pause of 0.65 s.
- Near the top or the bottom, the list scrolls.
- Below the last row: last of the roots *(design)*.
- The category a row was dropped onto is unfolded.

**What VoiceOver says** (short messages on the mock-ups, announcements in the app *(design)*):

| When | Text |
| --- | --- |
| Moved under another category | « Cuisine est dans Maison » |
| Moved to the root | « Cuisine est tout en haut » |
| Placed elsewhere among the same categories | « Ordre changé, 2 sur 5 » *(the place: design)* |
| « Terminé », accepted | « Catégories réorganisées » |
| « Annuler » | « Rien n'a changé » |

**Actions of a row for VoiceOver** *(design)*: « Monter », « Descendre », « Déplacer vers… ».

**Alerts** *(design)*

| Case | Title | Message | Buttons |
| --- | --- | --- | --- |
| Dropped where its name is taken | « « Outils » existe déjà sous Maison. Pour réunir les deux, fusionne-les. », or « … à la racine. … » *(existing text)* | | « OK » |
| No answer | « Pas de réseau » | « Ton rangement reste à l'écran. Touche « Terminé » une fois connecté. » | « OK » |
| A category deleted, merged, renamed or moved meanwhile | « Tes catégories ont changé » | « L'une d'elles a été modifiée entre-temps : rien n'a été enregistré. Vérifie ton rangement, puis touche « Terminé ». » | « OK » |
| A move became impossible meanwhile, said as soon as the copy shows it | « Tes catégories ont changé » | « Ce qui n'est plus possible a été retiré. Vérifie ton rangement, puis touche « Terminé ». » | « OK » |
| Server without this gesture yet | « Serveur pas encore à jour » | « Il ne sait pas encore enregistrer un rangement. Réessaie après sa mise à jour de la nuit. » | « OK » |
| Left otherwise than by « Annuler », with changes | « Abandonner ton rangement ? » | | « Continuer » · « Abandonner » |

While the answer is awaited: « Envoi au serveur… », nothing can be touched.

## « Déplacer vers… »

Menu of the long press on a category: « Accepter » (a proposal) · « Modifier… » · **« Déplacer vers… »** (folder) · « Nouvelle sous-catégorie » · « Fusionner dans… » · « Supprimer » (when empty).

Sheet: « Annuler » · « Déplacer « Cuisine » » *(quotes: as « Fusionner « … » »)*. A first surface with one row, « Tout en haut, sans parent ». A second one with every possible category, set in by level, with its icon. The current place has an accent check. The category itself and those below it are absent.

Touching a place moves the category at once and closes the sheet; the category it went into is unfolded on the shelves. VoiceOver says « Cuisine est dans Maison » or « Cuisine est tout en haut ».

Siblings never arranged stay in alphabetical order: the category goes to its place by name, and last elsewhere *(design)*.
