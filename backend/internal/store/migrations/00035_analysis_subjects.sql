-- +goose Up
-- E9-10 (change analysis-prompt-13, design D7 and D8): what an analysis keeps for the related items
-- and the web supplement, and the descriptions the AI reads of the starting types and
-- sub-categories.

-- What it would be useful to search on the internet to complete the fiche, NULL when there is
-- nothing (RG-34). Not synced, sent nowhere. No existing row changes.
ALTER TABLE items ADD COLUMN web_question TEXT;

-- 1 when the capture note is no longer the one that the last request of the item sent in a batch holds:
-- its answer then keeps no question, since what the AI read is not known any more (RG-12, RG-34). Set
-- by SubmitBatch and by every write of user_note; the note itself is not kept twice. Not synced.
ALTER TABLE items ADD COLUMN note_changed INTEGER NOT NULL DEFAULT 0 CHECK (note_changed IN (0, 1));

-- What an item is about, one to three names given by the AI (RG-34), as written in name and as
-- compared in normalized_name (naming.CategoryKey, as RG-54). The composite foreign key ties the
-- subject and its item to the same user (RG-90). Not synced.
CREATE TABLE item_subjects (
    item_id         TEXT    NOT NULL,
    user_id         TEXT    NOT NULL,
    position        INTEGER NOT NULL CHECK (position BETWEEN 1 AND 3),
    name            TEXT    NOT NULL,
    normalized_name TEXT    NOT NULL,
    PRIMARY KEY (item_id, position),
    UNIQUE (item_id, normalized_name),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_subjects_name ON item_subjects (user_id, normalized_name);

-- The descriptions of docs/metier.md sections 6 and 7, given only where there is none (RG-52): to
-- each live starting type, under whatever name; to each starting sub-category still live, active,
-- bearing exactly its starting name and seeded with the starting tree (created_at = its user's
-- categories_seeded_at), wherever the user moved it, as 00016_category_icons.sql did. A category
-- renamed, deleted, merged, or created later under a starting name gets none.
--
-- Database-wide, like the other migrations: every user's categories, the seeding date read by
-- u.id = categories.user_id, so that no user's rows describe another's (RG-90).
--
-- Exception to "only nextChangeSeq writes sync_sequence" (internal/store/sequence.go), as in
-- 00006_analysis.sql, 00014_category_palette.sql and 00016_category_icons.sql: a migration is SQL
-- only (ADR-0032), so the sequence advances here, one value per row described, after its current
-- value, the types first, each table in the order of its ids; the next incremental sync answers them
-- (ADR-0035). Nothing else is written: not purged_through, not the database epoch.
CREATE TEMP TABLE type_descriptions (key TEXT PRIMARY KEY, description TEXT NOT NULL) STRICT;
INSERT INTO type_descriptions (key, description) VALUES
    ('tech_article', 'Article, annonce, notes de version, billet de blog technique.'),
    ('tutorial', 'Marche à suivre pour obtenir un résultat.'),
    ('tip', 'Conseil court et pratique.'),
    ('recipe', 'Recette de cuisine.'),
    ('place', 'Endroit à visiter : restaurant, bar, musée, balade, ville.'),
    ('resource', 'Outil, librairie, dépôt, site ou service à retenir.'),
    ('note', 'Idée, chose entendue, réflexion personnelle.');

CREATE TEMP TABLE category_descriptions (name TEXT PRIMARY KEY, description TEXT NOT NULL) STRICT;
INSERT INTO category_descriptions (name, description) VALUES
    ('Java & Spring', 'Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.'),
    ('Bases de données', 'SQL et NoSQL : modélisation, requêtes, index, performances, migrations.'),
    ('Front & mobile', 'Interfaces web et applications mobiles : React, JavaScript, TypeScript, CSS.'),
    ('Architecture & pratiques', 'Conception, API, tests, revue de code et méthodes de travail, quel que soit le langage.'),
    ('Outils & agents', 'Assistants de code, agents et outils construits sur l''IA.'),
    ('Modèles', 'Modèles d''IA : sorties, comparaisons, capacités, prix, fonctionnement.'),
    ('Usages au quotidien', 'Se servir de l''IA hors du développement : écrire, chercher, s''organiser.'),
    ('Conteneurs & orchestration', 'Docker, images, Compose, Kubernetes, Helm.'),
    ('CI/CD', 'Intégration et déploiement continus : pipelines, GitHub Actions, livraison.'),
    ('Cloud', 'Services des hébergeurs cloud : GCP, AWS, Azure, coûts.'),
    ('Auto-hébergement', 'Services installés chez soi : NAS, serveur maison, sauvegardes, réseau.'),
    ('Ménage', 'Nettoyer, laver, détacher, désodoriser.'),
    ('Bricolage', 'Réparer, monter, peindre, choisir ses outils et ses matériaux.'),
    ('Astuces pratiques', 'Petites solutions du quotidien qui ne sont ni du ménage ni du bricolage.'),
    ('Lille', 'Restaurants, sorties et lieux de Lille et de ses environs.');

-- The rows to describe; seq_offset = 1..N.
CREATE TEMP TABLE described_rows (
    is_category INTEGER NOT NULL,
    id          INTEGER NOT NULL,
    seq_offset  INTEGER NOT NULL UNIQUE,
    PRIMARY KEY (is_category, id)
) STRICT;
INSERT INTO described_rows (is_category, id, seq_offset)
WITH described(is_category, id) AS (
    SELECT 0, t.id FROM content_types t
     WHERE t.deleted_at IS NULL AND t.description IS NULL AND t.key IN (SELECT key FROM type_descriptions)
    UNION ALL
    SELECT 1, c.id FROM categories c
     WHERE c.deleted_at IS NULL AND c.status = 'active' AND c.description IS NULL
       AND c.name IN (SELECT name FROM category_descriptions)
       AND c.created_at = (SELECT u.categories_seeded_at FROM users u WHERE u.id = c.user_id))
SELECT is_category, id, ROW_NUMBER() OVER (ORDER BY is_category, id) FROM described;

UPDATE content_types
   SET description = (SELECT d.description FROM type_descriptions d WHERE d.key = content_types.key),
       change_seq = (SELECT value FROM sync_sequence WHERE id = 1)
                  + (SELECT r.seq_offset FROM described_rows r WHERE r.is_category = 0 AND r.id = content_types.id),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id IN (SELECT id FROM described_rows WHERE is_category = 0);
UPDATE categories
   SET description = (SELECT d.description FROM category_descriptions d WHERE d.name = categories.name),
       change_seq = (SELECT value FROM sync_sequence WHERE id = 1)
                  + (SELECT r.seq_offset FROM described_rows r WHERE r.is_category = 1 AND r.id = categories.id),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id IN (SELECT id FROM described_rows WHERE is_category = 1);
UPDATE sync_sequence SET value = value + (SELECT COUNT(*) FROM described_rows)
 WHERE id = 1 AND EXISTS (SELECT 1 FROM described_rows);

DROP TABLE described_rows;
DROP TABLE category_descriptions;
DROP TABLE type_descriptions;
