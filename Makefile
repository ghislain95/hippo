# Hippo: single entry point for local commands. The CI calls the same targets.
# Run `make` (or `make help`) to list them.

SHELL := /bin/bash
.DEFAULT_GOAL := help

VERSION ?= $(shell git describe --always --dirty 2>/dev/null || echo dev)

# Every Go command of the backend builds without assembly (reel-images, design D1, D15): the
# decoders of internal/framegrab and internal/imagecopy read hostile files, and Go checks the bounds
# of every line that reads them. A build without the tag stops on buildWithTagNoasm
# (internal/framegrab/noasm_required.go), never silently.
export GOFLAGS += -tags=noasm

# Generated files: never edited by hand, checked up to date by `make check-generated`.
GENERATED := api/fiches.gen.json \
	api/openapi.bundled.gen.json \
	backend/internal/httpapi/api.gen.go \
	backend/internal/analysis/schema/classify-item.bundled.json \
	backend/internal/analysis/prompt/prompt.gen.json \
	backend/internal/newswriting/prompt/prompt.gen.json \
	backend/internal/analysis/prompt/screen.gen.json \
	backend/internal/analysis/prompt/related.gen.json \
	backend/internal/analysis/prompt/web.gen.json \
	backend/internal/analysis/prompt/asked.gen.json \
	backend/internal/analysis/prompt/compare.gen.json \
	app/src/api/schema.gen.ts

# Fiche schemas → bundled classify_item schema and OpenAPI fiche components (ADR-0031, ADR-0035);
# system prompt → embedded copy of its fixed part and version (submit-nightly-batch, design.md D4);
# prompts and tool schemas of the editions → embedded copy (news-writing, design.md D12);
# prompts of the screen of a reel → embedded copy (reel-images, design.md D10);
# prompt and tool of the comparison of two fiches → embedded copy (related-items, design.md D13);
# prompt of the web search → embedded copy (web-supplement, design.md D15);
# prompts of the search and of the comparison that a capture note asks for, and tool of the second → embedded
# copies (capture-note, design.md D19, D20).
SCHEMABUNDLE := cd backend && go run ./cmd/schemabundle -schemas ../docs/prompt/schemas \
	-examples ../docs/prompt/schemas/examples \
	-out internal/analysis/schema/classify-item.bundled.json \
	-openapi-out ../api/fiches.gen.json \
	-prompt ../docs/prompt/system-prompt.md \
	-prompt-out internal/analysis/prompt/prompt.gen.json \
	-edition ../docs/prompt/edition \
	-edition-out internal/newswriting/prompt/prompt.gen.json \
	-screen ../docs/prompt/screen \
	-screen-out internal/analysis/prompt/screen.gen.json \
	-related ../docs/prompt/related \
	-related-out internal/analysis/prompt/related.gen.json \
	-web ../docs/prompt/web \
	-web-out internal/analysis/prompt/web.gen.json \
	-asked ../docs/prompt/asked \
	-asked-out internal/analysis/prompt/asked.gen.json \
	-compare ../docs/prompt/compare \
	-compare-out internal/analysis/prompt/compare.gen.json

# infra/.env is optional for the local targets: without it, variables come from the shell.
LOCAL_ENV_FILE := infra/.env
LOAD_LOCAL_ENV := set -a; if [ -f $(LOCAL_ENV_FILE) ]; then . ./$(LOCAL_ENV_FILE); fi; set +a

LYCHEE_FLAGS := --offline --no-progress --include-fragments --hidden \
	--exclude-path node_modules --exclude-path .claude/worktrees --exclude-path .git

.PHONY: help
help: ## List the available targets
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# --- Setup -------------------------------------------------------------------

.PHONY: setup
setup: ## Install the git hooks and the project dependencies (once per clone)
	lefthook install
	cd api && npm ci --no-fund --no-audit
	cd app && npm ci --no-fund --no-audit

# --- Aggregate ---------------------------------------------------------------

.PHONY: check
check: check-secrets check-docs check-tooling check-openspec lint-api check-schemas check-backend check-app check-swift check-infra check-generated ## Run every check the CI runs

# --- Code generation -----------------------------------------------------------

.PHONY: generate
generate: ## Regenerate the code built from api/openapi.yaml and docs/prompt/schemas/ (order matters)
	$(SCHEMABUNDLE)
	cd api && npx --no-install redocly bundle openapi.yaml --ext json --output openapi.bundled.gen.json
	cd backend/internal/httpapi && go tool oapi-codegen -config oapi-codegen.yaml ../../../api/openapi.bundled.gen.json
	cd api && npm run --silent generate

.PHONY: check-generated
check-generated: generate ## Fail if a generated file is not up to date with its source
	@if [ -n "$$(git status --porcelain -- $(GENERATED))" ]; then \
		git --no-pager diff --stat -- $(GENERATED); \
		echo "Generated files are out of date: run 'make generate' and commit the result."; \
		exit 1; \
	fi

.PHONY: fmt
fmt: ## Format the Go code (gofumpt, goimports) and the app (Prettier)
	cd backend && golangci-lint fmt ./...
	cd app && npx --no-install prettier --write --log-level warn .

# --- Repository-wide checks --------------------------------------------------

.PHONY: check-secrets
check-secrets: ## Scan the git history for secrets
	gitleaks git --redact --no-banner

.PHONY: check-docs
check-docs: ## Check the internal links of the Markdown files
	lychee $(LYCHEE_FLAGS) './**/*.md'

.PHONY: check-tooling
check-tooling: ## Test the agent hooks, check that `make check` covers the CI and that local agent state is ignored, lint the shell scripts
	bash .claude/hooks/block-git-writes.test.sh
	bash .claude/hooks/protect-files.test.sh
	bash .github/scripts/check-gitignore.sh
	bash .github/scripts/check-ci-parity.test.sh
	bash .github/scripts/check-ci-parity.sh
	bash app/scripts/install-iphone.test.sh
	shellcheck -S warning .claude/hooks/protect-files.sh .claude/hooks/protect-files.test.sh .claude/hooks/format-on-edit.sh app/scripts/*.sh .github/scripts/*.sh
	shellcheck -S error .claude/hooks/block-git-writes.sh .claude/hooks/block-git-writes.test.sh
	actionlint

.PHONY: check-openspec
check-openspec: ## Validate every OpenSpec spec and change
	openspec validate --all --no-interactive

# --- API contract ------------------------------------------------------------

.PHONY: lint-api
lint-api: ## Lint the OpenAPI contract (Redocly)
	cd api && npx --no-install redocly lint openapi.yaml

# --- Backend -----------------------------------------------------------------

.PHONY: check-backend
check-backend: lint-backend test-backend test-backend-bounds build-backend ## Lint, test and build the backend

.PHONY: lint-backend
lint-backend: ## Lint the Go code (golangci-lint, depguard architecture rules)
	cd backend && golangci-lint run ./...

# The default limit of go test (10 minutes per package) catches a hung test: since the tests
# open a copy of a migrated database and those of the longest packages run in parallel
# (docs/dev/testing.md), a package under -race on a CI runner stays well under it. internal/store,
# played one test after another beside internal/analysis, reached it on 2026-12-23.
# PART plays a part of the packages, for the parallel jobs of the CI: httpapi, store, analysis (with
# the commands that take long), promptev (the eval set, whose time grows with each case), or others,
# which is every package that the first four leave, so that a new package is never forgotten.
TEST_PART_httpapi := /internal/httpapi$$
TEST_PART_store := /internal/store$$
TEST_PART_analysis := /internal/analysis$$|/cmd/(hippo|tryedition)$$
TEST_PART_promptev := /internal/promptev$$|/cmd/evalprompt$$
.PHONY: test-backend
test-backend: ## Run the Go tests (unit and integration on a real SQLite), with the race detector (PART=httpapi|store|analysis|promptev|others)
	@cd backend && case "$(PART)" in \
		"") packages=./... ;; \
		others) packages=$$(go list ./... | grep -Ev '$(TEST_PART_httpapi)|$(TEST_PART_store)|$(TEST_PART_analysis)|$(TEST_PART_promptev)') ;; \
		httpapi|store|analysis|promptev) packages=$$(go list ./... | grep -E '$(TEST_PART_$(PART))') ;; \
		*) echo "PART: httpapi, store, analysis, promptev or others" >&2; exit 2 ;; \
	esac && echo "go test -race -cover: $(or $(PART),every package)" && go test -race -cover $$packages

# Under the race detector the child accepts a longer decoding (framegrab.MaxSoftStop): the bound of
# production is tested without it.
.PHONY: test-backend-bounds
test-backend-bounds: ## Test the bounds of the decoding of a video as in production, without the race detector
	cd backend && go test -run 'TestGrabber' ./internal/framegrab

.PHONY: build-backend
build-backend: ## Build the backend binary into backend/bin/
	cd backend && CGO_ENABLED=0 go build -trimpath -ldflags "-X main.version=$(VERSION)" -o bin/hippo ./cmd/hippo

.PHONY: dev
dev: ## Run the backend locally on 127.0.0.1:8080 (variables from infra/.env if present)
	@mkdir -p data/dev data/dev-backups
	@$(LOAD_LOCAL_ENV); cd backend && HTTP_ADDR=127.0.0.1:8080 DATA_DIR=../data/dev BACKUP_DIR=../data/dev-backups go run -ldflags "-X main.version=$(VERSION)" ./cmd/hippo

# The eval set calls the AI service at the standard price: never in `make check` nor in the CI, and
# a dry run first (docs/prompt/eval-set.md). It runs from the root, so that a relative EVAL_DIR
# means what it says; PRICES="model=input/output" prices a model the command does not know. make
# exports the variables of its command line: the shell reads them there, whatever quotes they hold,
# and before it loads the local environment, which can so never change the spending cap.
.PHONY: eval-prompt
eval-prompt: ## Play the prompt eval set, PAID; free estimate with DRY_RUN=1 (CASES, MODELS, RUNS, THINKING, EVAL_DIR, MAX_USD, PRICES)
	@cd backend && go build -o bin/evalprompt ./cmd/evalprompt
	@args=($${CASES:+-cases "$$CASES"} $${MODELS:+-models "$$MODELS"} $${EVAL_DIR:+-extra-dir "$$EVAL_DIR"} \
		$${RUNS:+-runs "$$RUNS"} $${MAX_USD:+-max-usd "$$MAX_USD"} $${PRICES:+-prices "$$PRICES"} \
		$(if $(filter 0,$(THINKING)),-thinking=false) $(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(LOAD_LOCAL_ENV); backend/bin/evalprompt "$${args[@]}"

# The trial of the morning editions calls the AI service too (news-writing, design D14): 0.70 $ at
# most over all its runs (agreed by Ghislain on 19 December 2026, dismiss-learns design D12), a
# constant of the command that no variable raises. FOLLOW=N follows, DISMISS=N dismisses, never the
# same, N events after the first morning. ARTICLES is a database of
# Hippo, only read, and OUT the folder of the report, both outside any repository; COMPARE="tool
# low strict" also plays the first morning in those ways. Its variables are read as those of eval-prompt;
# a dry run does not even load the local environment.
.PHONY: try-edition
try-edition: ## Play saved mornings through the edition, PAID (0.70 $ over all runs); free estimate with DRY_RUN=1 (ARTICLES, MORNINGS, OUT, COMPARE, FOLLOW, DISMISS)
	@cd backend && go build -o bin/tryedition ./cmd/tryedition
	@args=(-articles "$$ARTICLES" -mornings "$$MORNINGS" -out "$$OUT" $${COMPARE:+-compare "$$COMPARE"} $${FOLLOW:+-follow "$$FOLLOW"} $${DISMISS:+-dismiss "$$DISMISS"} \
		$(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(if $(filter-out 0,$(DRY_RUN)),,$(LOAD_LOCAL_ENV);) backend/bin/tryedition "$${args[@]}"

# The trial of the reading of the screen of a reel calls the AI service too (reel-images, design D11),
# on the fictional videos of backend/testdata/screen: 0.10 $ at most a run, a constant of the command
# that MAX_USD only lowers. A dry run does not even load the local environment.
.PHONY: try-screen
try-screen: ## Play the reading of the screen of a reel on fictional videos, PAID (0.10 $ at most a run); free estimate with DRY_RUN=1 (VIDEOS, RUNS, MAX_USD)
	@cd backend && go build -o bin/tryscreen ./cmd/tryscreen
	@args=($${VIDEOS:+-videos "$$VIDEOS"} $${RUNS:+-runs "$$RUNS"} $${MAX_USD:+-max-usd "$$MAX_USD"} \
		$(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(if $(filter-out 0,$(DRY_RUN)),,$(LOAD_LOCAL_ENV);) backend/bin/tryscreen "$${args[@]}"

# The trial of the links between two fiches calls the AI service too (related-items, design D13), on the
# fictional pairs of backend/testdata/related: 0.10 $ at most a run, a constant of the command that
# MAX_USD only lowers. Its variables are read as those of eval-prompt, so that the local environment
# never changes the cap; a dry run does not even load it.
.PHONY: try-related
try-related: ## Play the comparison of two fiches on fictional pairs, PAID (0.10 $ at most a run); free estimate with DRY_RUN=1 (PAIRS, RUNS, MAX_USD)
	@cd backend && go build -o bin/tryrelated ./cmd/tryrelated
	@args=($${PAIRS:+-pairs "$$PAIRS"} $${RUNS:+-runs "$$RUNS"} $${MAX_USD:+-max-usd "$$MAX_USD"} \
		$(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(if $(filter-out 0,$(DRY_RUN)),,$(LOAD_LOCAL_ENV);) backend/bin/tryrelated "$${args[@]}"

# The web search of a supplement (web-supplement, design D15), PAID, on Ghislain's agreement only, on the
# ten cases of backend/testdata/web: 0.08 $ at most for STEP=1, 0.18 $ for STEP=2, 0.04 $ for one case
# played again (CASES=4), constants of the command. A dry run does not load the local environment.
.PHONY: try-web
try-web: ## Play the web search of a supplement on its cases, PAID (STEP=1 or 2, or CASES, one case); free estimate with DRY_RUN=1
	@cd backend && go build -o bin/tryweb ./cmd/tryweb
	@args=($${STEP:+-step "$$STEP"} $${CASES:+-cases "$$CASES"} $(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(if $(filter-out 0,$(DRY_RUN)),,$(LOAD_LOCAL_ENV);) backend/bin/tryweb "$${args[@]}"

# The search that a capture note asks for (capture-note, design D23), PAID, on Ghislain's agreement only: the
# command of try-web, with its own prompt, on the eight cases of backend/testdata/asked. 0.20 $ at most for
# all of them, 0.11 $ for four at most after a correction (CASES="1 2 8"), constants of the command. A dry
# run does not load the local environment.
.PHONY: try-asked
try-asked: ## Play the web search that a note asks for on its cases, PAID (0.20 $ at most; CASES, four at most, 0.11 $); free estimate with DRY_RUN=1
	@cd backend && go build -o bin/tryweb ./cmd/tryweb
	@args=(-asked $${CASES:+-cases "$$CASES"} $(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(if $(filter-out 0,$(DRY_RUN)),,$(LOAD_LOCAL_ENV);) backend/bin/tryweb "$${args[@]}"

# The comparison that a capture note asks for (capture-note, design D23), PAID, on Ghislain's agreement only,
# on the fictional pairs of backend/testdata/compare: 0.04 $ at most a run, a constant of the command that
# MAX_USD only lowers. A dry run does not load the local environment.
.PHONY: try-compare
try-compare: ## Play the comparison that a note asks for on fictional pairs, PAID (0.04 $ at most a run); free estimate with DRY_RUN=1 (PAIRS, RUNS, MAX_USD)
	@cd backend && go build -o bin/trycompare ./cmd/trycompare
	@args=($${PAIRS:+-pairs "$$PAIRS"} $${RUNS:+-runs "$$RUNS"} $${MAX_USD:+-max-usd "$$MAX_USD"} \
		$(if $(filter-out 0,$(DRY_RUN)),-dry-run)); \
	$(if $(filter-out 0,$(DRY_RUN)),,$(LOAD_LOCAL_ENV);) backend/bin/trycompare "$${args[@]}"

.PHONY: image
image: ## Build the backend Docker image (hippo:local)
	docker build --build-arg VERSION=$(VERSION) -t hippo:local backend

# --- Fiche schemas -----------------------------------------------------------

.PHONY: check-schemas
check-schemas: ## Validate the fiche examples and check both schema outputs are up to date
	$(SCHEMABUNDLE) -check

# --- App ---------------------------------------------------------------------

EXPO_DOCTOR := expo-doctor@1.21.5

.PHONY: check-app
check-app: lint-app typecheck-app test-app doctor-app ## Lint, type-check and test the app, check its Expo configuration

.PHONY: lint-app
lint-app: ## Lint the app (ESLint, Prettier)
	cd app && npx --no-install eslint . --max-warnings=0
	cd app && npx --no-install prettier --check --log-level warn .

.PHONY: typecheck-app
typecheck-app: ## Type-check the app (tsc --noEmit)
	cd app && npx --no-install tsc --noEmit

# PART=1/3 plays a third of the test files, for the parallel jobs of the CI: jest cuts the whole list
# itself, so that a new file is never forgotten.
.PHONY: test-app
test-app: ## Run the app tests (jest-expo, React Native Testing Library); a part of them with PART=1/3
	cd app && npx --no-install jest --coverage --coverageReporters=text-summary $(if $(PART),--shard=$(PART))

# expo-doctor compares the installed SDK packages with the versions the Expo API lists *today* for
# the installed SDK: every Expo patch release would turn CI red on a pull request that changed
# nothing in the app. `doctor-app` skips that check so its result depends on the code only;
# `doctor-app-versions` runs it, in CI only on a pull request that changes the app dependencies
# (docs/dev/workflow.md, "Dépendances").
.PHONY: doctor-app
doctor-app: ## Check the Expo project configuration (expo-doctor, without the SDK version check)
	cd app && EXPO_DOCTOR_SKIP_DEPENDENCY_VERSION_CHECK=1 npx --yes $(EXPO_DOCTOR)

.PHONY: doctor-app-versions
doctor-app-versions: ## Check that the app packages match the versions the Expo SDK expects today
	cd app && npx --yes $(EXPO_DOCTOR)

.PHONY: app
app: ## Start the Expo dev server for the development build (HIPPO_API_URL, HIPPO_API_TOKEN)
	cd app && npx --no-install expo start --dev-client

# AppKit draws them: neither `make generate` nor the CI makes them. app/art/manifest.test.js checks that
# the images go with their sources (ADR-0056).
.PHONY: art
art: ## Make the drawings and icons of the app from app/art/ (on a Mac, then commit the images)
	node --experimental-strip-types --no-warnings app/art/build.mjs

.PHONY: build-ios-sim
build-ios-sim: ## Prebuild and build the app and its extensions for the simulator (HIPPO_API_TOKEN)
	app/scripts/build-ios-sim.sh

.PHONY: ipa
ipa: ## Build the unsigned app/build/Hippo.ipa for SideStore (HIPPO_API_URL https, HIPPO_API_TOKEN)
	app/scripts/build-ipa.sh

.PHONY: install-iphone
install-iphone: ## Update main, then build, sign with Xcode and install the app on the iPhone (docs/runbook-ios.md)
	app/scripts/install-iphone.sh

# --- Extensions (Swift) -----------------------------------------------------------
# swift format ships with Xcode; the rules are in app/targets/.swift-format (design D12). Only
# files git does not ignore are linted, so the generated build configuration never matters.

SWIFT_FILES = git ls-files -z --cached --others --exclude-standard -- 'app/targets/*.swift'

.PHONY: check-swift
check-swift: lint-swift test-swift ## Lint and test the Swift code of the extensions

.PHONY: lint-swift
lint-swift: ## Lint the Swift code of the extensions (swift format, strict)
	$(SWIFT_FILES) | xargs -0 swift format lint --strict --configuration app/targets/.swift-format

.PHONY: format-swift
format-swift: ## Format the Swift code of the extensions in place
	$(SWIFT_FILES) | xargs -0 swift format format --in-place --configuration app/targets/.swift-format

.PHONY: test-swift
test-swift: ## Run the tests of the extensions' pure logic (swift test)
	cd app/targets && swift test

# --- Local stack (Docker Compose, without Tailscale) ----------------------------

COMPOSE_LOCAL := docker compose -f infra/docker-compose.local.yml

.PHONY: up
up: ## Build and start the local stack on 127.0.0.1:8080 (variables from infra/.env or the shell)
	@mkdir -p infra/backups
	VERSION=$(VERSION) $(COMPOSE_LOCAL) up --build --detach --wait

.PHONY: down
down: ## Stop the local stack (the data stays in infra/data/, the backups in infra/backups/)
	API_TOKEN=$${API_TOKEN:-unused-by-down} $(COMPOSE_LOCAL) down

.PHONY: logs
logs: ## Follow the logs of the local stack
	API_TOKEN=$${API_TOKEN:-unused-by-logs} $(COMPOSE_LOCAL) logs --follow

.PHONY: check-infra
check-infra: ## Validate both compose files and their invariants (infra/check-compose.sh), test the update script
	API_TOKEN=check HIPPO_IMAGE_TAG=check BACKUP_HOST_DIR=/check docker compose -f infra/docker-compose.yml config --quiet
	API_TOKEN=check $(COMPOSE_LOCAL) config --quiet
	shellcheck -S warning infra/check-compose.sh infra/hippo-update.sh infra/hippo-update.test.sh
	bash infra/check-compose.sh
	bash infra/hippo-update.test.sh

# --- Agent tooling ---------------------------------------------------------------

.PHONY: graph
graph: ## Rebuild the graphify knowledge graph of the code (local, never committed)
	graphify update .
	graphify check-update .
