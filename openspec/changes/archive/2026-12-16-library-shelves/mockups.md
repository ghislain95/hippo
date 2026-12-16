# Mockups

Validated by Ghislain on 2026-12-15 and 2026-12-16 (direction A). Contents are invented. French texts are part of the validation; sizes are indicative and come from the theme when it has them. Texts marked *(design)* were not on the mock-ups and were chosen in `design.md`.

Also on the mock-ups, for the next change (`category-order`): « Organiser », « Déplacer vers… », the order chosen by the user.

## Tab bar

Two tabs: « Aujourd'hui » (sun), « Bibliothèque » (books).

## The shelves

From top to bottom:

1. Buttons « Capturer » (＋) and « Réglages » (⚙); large title « Bibliothèque »; search « Rechercher »; sync line « À jour ».
2. « À envoyer », only when a capture waits (unchanged).
3. Four shortcuts side by side, each on its own surface, 74 points high: an accent symbol and a bold number, the name below. « À lire » (book), « En cours » (clock), « Épinglés » (pin), « À trier » (tray). At the accessibility sizes, one per line *(design)*.
4. « Tous les éléments » (books), with its number, alone on a surface.
5. Heading « Catégories », with « Tout replier » at its right while one is unfolded. Below, on one surface, the roots: tinted square with the icon, name, « Proposée » for a proposal, number, and an arrow pointing right when it has subcategories. 52 points for a root, 46 below.
6. Last row of the categories, in accent: ＋ « Nouvelle catégorie ».
7. On another surface, « Types » and « Tags », each with how many there are and an arrow.
8. « Appui long sur une catégorie, un type ou un tag pour le gérer. » *(kept from Explorer)*.

**Unfolded category**: its name is semibold and its arrow points down, turning in 0.18 s, or at once with reduced motion. Under it, set in: « Tout Tech » in accent with a tray and the number of the whole, then each subcategory with its bare icon, its number and its own arrow. Several levels can be open: Tech, Dev, Java & Spring, Spring Boot. The touched row stays where it is.

**Folded category holding proposals** *(design)*: « 1 proposée », « 2 proposées ». Types: « 1 proposé », « 2 proposés ».

**Unfolded types**: one row each, its symbol, its name, its number. **Unfolded tags**: chips that wrap, name then number in muted: `spring-boot` 6, `docker` 5.

**Long press on a category**: the existing menu: « Modifier… », « Nouvelle sous-catégorie », « Fusionner dans… », « Supprimer » when it is empty.

**Search**: while a text is typed, the results take the place of everything under the search, as rows without bands. Above them *(design)*: « Filtrer », the active filters, « 2 résultats ».

## A list

Back button « Bibliothèque »; « Capturer » and « Filtrer » (three lines getting shorter); large title: « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », or the name of the category, type or tag. Then the sync line *(design)*, then the bands.

**Page of a category**: under the title, its icon *(design: beside the title on the mock-ups)*, the path above it and its number, « Tech · 12 éléments », « 1 élément ». Then a row that scrolls sideways: « Tout », « Bases de données 3 », « Java & Spring 5 »; the chosen one is filled with the accent.

**Bands**: a muted title with the number at its right, then the rows on one surface. « Épinglés » with a pin, « Cette semaine », « Plus tôt en décembre », « Novembre », « Octobre », « Décembre 2025 » *(design: the year)*. On the mock-ups the titles stick to the top; they scroll with the rows *(design D6)*.

**Row**, 64 points at least: at the left the icon of the category in its tinted square; the title in semibold, two lines at most; below, muted, on one line, « Java & Spring · exemple-java.dev · 9 min ». At the right a dot for an item to read, « 45 % » for one in progress, a check for a read one, whose title is muted; a pin under it when pinned, a lock when private *(design)*. « En attente », « Échec » and « À trier » on their own line *(design)*.

## The sheet « Filtrer » *(design)*

- First step: « Effacer » · « Filtrer » · « OK ». Rows « Épinglés », « À lire », « En cours », « Lu », « À trier », checked when chosen; then « Catégorie », « Type », « Tags » with their value (« Toutes », « Tous », « Aucun » without any) and a chevron. What the page already is, is absent.
- Choices: « ‹ Filtrer » · « Catégorie », « Type » or « Tags » · « OK »; each with its number. « Aucune catégorie », « Aucun type », « Aucun tag ».

Active filters above the list: filled chips with a ✕, on several lines if needed.

## Empty lists

| Case | Text |
| --- | --- |
| The page holds nothing | « Rien ici » · « Aucun élément ne correspond. » |
| The copy holds no item | « Encore rien à ranger » · « Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit. » · button « Capturer » |
| Search, filters, or both | « Aucun résultat » · « Aucun élément ne contient tous ces mots. », « Aucun élément ne correspond à ces filtres. », « Aucun élément ne contient tous ces mots avec ces filtres. » · « Retirer les filtres » *(unchanged)* |

Without any item, the shelves show every shortcut at 0 and the categories.
