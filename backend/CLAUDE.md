# backend/ — service Go

Binaire Go unique : API HTTP, stockage SQLite, extraction, batch nocturne ([ADR-0003](../docs/adr/0003-backend-go.md)). Conventions complètes : [`docs/dev/conventions-backend.md`](../docs/dev/conventions-backend.md). Tests : [`docs/dev/testing.md`](../docs/dev/testing.md).

## Règles critiques

- Librairie standard (`net/http`, `log/slog`) ; aucune dépendance nouvelle sans accord de Ghislain.
- Contrat d'abord : `api/openapi.yaml`, puis `make generate`. `*.gen.go` ne s'édite jamais.
- `user_id` dans chaque requête sur une table métier (RG-90) ; jamais d'élément privé vers l'IA (RG-12) ; budget vérifié avant chaque envoi (RG-81).
- Handlers sans logique métier ; seul `internal/analysis/anthropic` importe le SDK Anthropic, seuls `internal/imagecopy` et `internal/framegrab` importent `golang.org/x/image`, seul `internal/imagecopy` le décodeur HEIC `github.com/gen2brain/h265`, seul `internal/framegrab` le décodeur vidéo `github.com/gen2brain/h264` et `github.com/gen2brain/demux`, seul `internal/naming` importe `golang.org/x/text` (règles `depguard` de `.golangci.yml`).
- **Tout se construit avec `-tags noasm`** (décodeurs sans assembleur devant un fichier hostile) : les cibles `make` l'ajoutent ; une commande `go` lancée à la main le prend aussi, sinon la compilation s'arrête sur `buildWithTagNoasm`.
- Un grand processus enfant (`copy-image` sous ses grandes limites, `grab-frames`) prend son tour, un à la fois pour tout le service : `cmd/hippo/turn.go` ([ADR-0038](../docs/adr/0038-limite-memoire-384-mo.md)).
- Migrations : nouveau fichier `internal/store/migrations/NNNNN_<nom>.sql`, jamais la modification d'un fichier existant.
- Logs JSON sans secret ni contenu d'élément.
- Tests d'intégration sur vraie SQLite (`t.TempDir()`), sans réseau ; un scénario OpenSpec = un sous-test nommé d'après lui.

## Commandes (depuis la racine du dépôt)

```bash
make dev             # lance le backend sur 127.0.0.1:8080 (variables de infra/.env)
make check-backend   # lint + tests (-race) + build
make test-backend    # go test -race -cover ./...
make lint-backend    # golangci-lint run
make fmt             # formate le Go (gofumpt, goimports) et l'appli
make eval-prompt DRY_RUN=1   # estime le coût du jeu de test du prompt, sans clé ni envoi ; sans DRY_RUN : payant, sur accord (/eval-prompt)
make try-edition DRY_RUN=1 ARTICLES=… MORNINGS="2026-12-15 2026-12-16" [FOLLOW=3] [DISMISS=6]   # estime un essai de l'édition du matin ; sans DRY_RUN : payant, 0,70 $ au plus pour tous les essais réunis (accord de Ghislain du 19 décembre 2026), OUT=… pour le rapport
make try-screen DRY_RUN=1   # estime l'essai de la lecture de l'écran d'un reel, sur des vidéos fictives ; sans DRY_RUN : payant, 0,10 $ au plus par passage, sur accord
make try-related DRY_RUN=1   # estime l'essai de la comparaison de deux fiches, sur des paires fictives (PAIRS, RUNS) ; sans DRY_RUN : payant, 0,10 $ au plus par passage, sur accord
make try-web DRY_RUN=1   # estime l'essai de la recherche sur internet, sur ses dix cas ; sans DRY_RUN : payant, STEP=1 (0,08 $ au plus), STEP=2 (0,18 $) ou CASES="4" (0,04 $), sur accord
make try-asked DRY_RUN=1   # estime l'essai de la recherche que la note de capture demande, sur ses huit cas ; sans DRY_RUN : payant, 0,20 $ au plus (0,11 $ avec CASES, quatre au plus), sur accord
make try-compare DRY_RUN=1   # estime l'essai de la comparaison que la note de capture demande, sur des paires fictives (PAIRS, RUNS) ; sans DRY_RUN : payant, 0,04 $ au plus par passage, sur accord
make generate        # api.gen.go et schéma de fiches assemblé
```
