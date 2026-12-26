---
name: eval-prompt
description: Run the prompt eval set (docs/prompt/eval-set.md) against the analysis prompt and schemas, produce the report and compare it with the previous one. Use before shipping any change to the system prompt, a fiche schema or the classify_item envelope, and before going live. Costs real money (direct Anthropic API calls): always ask Ghislain first.
argument-hint: "[case ids to run, default: all]"
---

# /eval-prompt — jeu de test du prompt

Le jeu de test est le test le plus important du projet (`docs/prompt/eval-set.md`) : il vérifie que les fiches ne perdent rien, que le classement est juste et que le coût reste maîtrisé.

## 0. Préconditions (s'arrêter si l'une manque, en le disant)

- `ANTHROPIC_API_KEY` est disponible dans l'environnement du harnais **sans que l'agent lise `.env`** : `make eval-prompt` charge `infra/.env` lui-même. Sans clé, la commande s'arrête et le dit ; l'estimation (`DRY_RUN=1`) marche quand même.
- La version du prompt (`docs/prompt/system-prompt.md`) et des schémas modifiés est incrémentée, et `make check-schemas` passe.

## 1. Estimer, puis demander l'accord (obligatoire, à chaque passage)

```bash
make eval-prompt DRY_RUN=1 CASES="<ids ou vide>" MODELS="<modèles ou vide>" RUNS=<essais>
```

Rien n'est envoyé. Les appels réels sont directs, au plein tarif. Avant de les lancer, écrire à Ghislain :
- les cas qui vont tourner (tous, ou `$ARGUMENTS`), les modèles et le nombre d'essais (3 avant de livrer un modèle ou un prompt) ;
- le coût probable et le coût maximal affichés (une seconde passe y est comptée pour chaque cas qui a un texte ; le maximal compte aussi une réponse redemandée par cas), et le plafond `MAX_USD` proposé ;
- la raison du passage (changement testé).
- quand un essai demande plusieurs commandes : ce que les précédentes ont coûté, et le total. **`MAX_USD` vaut pour une commande** : la suivante repart de zéro, personne d'autre ne fait la somme.
Attendre un « oui » explicite. Sans accord : s'arrêter.

## 2. Lancer

```bash
make eval-prompt CASES="<ids ou vide>" MODELS="<modèles ou vide>" RUNS=<essais> MAX_USD=<plafond accordé>
```

| Variable | Rôle | Par défaut |
| --- | --- | --- |
| `CASES` | Cas à jouer, par numéro ou par nom, séparés par des espaces | Tous |
| `MODELS` | Modèles à comparer ; chaque cas est joué sur chacun | Le modèle de production |
| `RUNS` | Nombre d'essais par cas, chacun sur une base neuve | 1 |
| `THINKING` | `0` : l'IA répond sans réfléchir, pour comparer à la production ; le rapport s'appelle alors `…-no-thinking.md` | — |
| `EVAL_DIR` | Second dossier de cas, hors de tout dépôt git : les vrais contenus | Aucun |
| `MAX_USD` | Plafond de dépense du passage, en dollars | 0.50 |
| `PRICES` | Prix d'un modèle que la commande ne connaît pas : `modèle=entrée/sortie`, en dollars par million de tokens | — |
| `DRY_RUN` | `1` : estimer sans rien envoyer | — |

Chaque cas est un appel direct (pas un batch), plus le même appel une fois de plus si sa réponse est rejetée (RG-35), plus une seconde passe si sa fiche a perdu un fait (RG-39). Un appel qui pourrait dépasser le plafond n'est pas envoyé : le passage s'arrête et le rapport nomme les cas non joués ; un cas dont la nouvelle demande ou la seconde passe ne tient pas sous le plafond n'est pas jugé. Une clé refusée ou un modèle inconnu arrête aussi le passage.

La commande échoue si le passage s'arrête, si un contrôle bloquant échoue, ou si un cas n'est **pas jugé**. Un échec bloquant dans un seul essai suffit. Seul un passage qui a jugé chaque cas sans échec bloquant vaut feu vert.

Le rapport est `reports/<AAAA-MM-JJ>-prompt-v<n>.md` dans le dossier des cas : un pour `backend/testdata/eval/`, un pour `EVAL_DIR`. Un rapport n'est jamais écrasé. Celui d'`EVAL_DIR` ne se copie jamais dans le dépôt.

## 3. Lire le rapport

- **Bloquant** : un échec sur les points 1 (schéma), 4 (`must_contain`, `must_not_contain`, `fiche_values`), 5 (`code_verbatim`), 7 (adresse inventée), 8 (`max_extra_sections`, `max_missing_facts`), 9 (`question_must_not_contain`) ou 11 (ce que la note de capture a fait écarter et ce qu'elle ajoute, RG-155) de la notation, et une catégorie inattendue dans un cas qui a `category_blocks` (68, 69, 78). Le changement ne part pas.
- **Point 9** : il juge la question que l'IA a rendue, même quand Hippo l'a écartée ensuite. Une question qui répète la note de capture partirait vers un service extérieur : c'est un défaut du prompt, pas un détail.
- **`must_not_contain`** est cherché dans tout ce que l'IA affirme, et le rapport dit où. Pas dans la question, qui a sa propre liste (point 9) : elle demande souvent ce que la source ne dit pas.
- **Fiches écrites en texte** (tableau « Comparaison ») : leur nombre, ou celui des réponses rejetées, qui monte dit que le schéma est devenu trop lourd pour le modèle.
- Une réponse invalide garde sa classe d'erreur et sa réponse brute dans le rapport.
- **Non jugé** (dit en tête du rapport) : pas de réponse exploitable, au premier appel, à la nouvelle demande ou à la seconde passe. Ce n'est ni un échec du prompt ni un succès : le changement ne part pas tant que ces cas n'ont pas été rejoués, avec un nouvel accord.
- **Réponses rejetées puis redemandées, liens retirés** : pas des échecs, mais à signaler avec leur nombre : le prompt les a laissés passer, Hippo les a rattrapés.
- **Contrôle des fiches** : les passages manquants avant et après la seconde passe, et pourquoi une seconde fiche a été refusée. Les chiffres d'un sujet que la note de capture écarte y comptent comme manquants : c'est attendu. Un vrai fait encore perdu se signale, même sans échec bloquant.
- **Sections libres** (RG-103) : dans les fiches, chercher celles qui répètent un champ, qui remplissent pour remplir, ou qui ont vidé un champ du type. Aucun contrôle automatique ne le voit.
- **Chiffres et mots de code absents de la source**, sous chaque fiche : à vérifier un par un, sans en faire un échec. Une durée convertie y figure à tort ; un vrai chiffre inventé se signale (RG-37).
- **Catégories secondaires, sujets et questions** : comparer le tableau aux parts visées (une fiche sur cinq, un lien sur trois, hors cas qui en attendent). Au-dessus, le prompt est trop large. Lire sous chaque fiche la secondaire (parle-t-elle vraiment d'un second sujet ?), les sujets (un nom précis, pas un mot large) et la question, vide comprise.
- Non bloquant : type, catégorie principale (sauf `category_blocks`) ou secondaires, sujets, présence d'une question, `content_ok`, `freshness` ; à expliquer.
- Comparer deux rapports par leur tableau « Comparaison » : réponses rejetées, faits manquants, types et catégories inattendus, durées. Les faits manquants d'un rapport d'avant le change `free-sections` ne comptent pas les fiches `resource` (`docs/prompt/eval-set.md`, « Rapport »).
- Comparer les modèles entre eux, et au rapport précédent : régressions et améliorations par cas, tokens et coût total.

## 4. Rendre compte

En trois blocs : verdict (bloquant ou non), tableau des cas en échec avec la cause, coût réel du passage. Proposer à Ghislain la relecture humaine (fidélité, clarté, classement, notées de 1 à 5) pour les cas changés ; ses notes vont dans le rapport.

Ne jamais : relancer en boucle pour « faire passer » un cas, modifier un `expected.json` pour l'aligner sur une réponse, ni committer un contenu de cas sans l'accord de Ghislain (dépôt public).
