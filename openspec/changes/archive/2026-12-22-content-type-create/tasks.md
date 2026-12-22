# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D7 are the decisions of `design.md`. Names in the tests are fictional (ADR-0027). Groups 1 to 4 are the backend and leave `make check` green without the app; groups 5 and 6 are the app.

# Backend

## 1. Rules, contract and migration

- [x] 1.1 `docs/metier.md`: RG-57 and RG-72, word for word from `design.md`. `docs/glossary.md`: section « Vocabulary ». `docs/backlog.md`: E9-08. Verify `make check-docs`.
- [x] 1.2 `api/openapi.yaml` 0.23.0: `createContentType`, `deleteContentType`, `ContentTypeCreate`, `description` on `ContentType` and `ContentTypePatch`, the texts of `updateContentType`, `mergeContentType` and `ContentTypeKey`, the problem types `type-has-template` and `type-not-empty` in place of `type-not-proposed`. `make generate`, `make lint-api`, `make check-generated`; stubs in `httpapi/stubs.go` until group 3; the app's fixtures of a type take `description`, so that `make check-app` stays green.
- [x] 1.3 `store/migrations/00032_type_description.sql` (D1) and `latestVersion`; a migration test: a base of version 31 keeps its types, `description` null, and no `change_seq` moves.

## 2. Backend: create and describe

- [x] 2.1 Failing tests in `httpapi/types_create_test.go` and `types_test.go`: every scenario of « A content type is created… », « The server makes the key of a created type », « The description of a type… » and « An edit of a type applies its members all or nothing ». Unit table of `naming.TypeKey`.
- [x] 2.2 `naming.TypeKey` (D2); `store.CreateContentType`; `ContentTypeEdit.Description`; `Description` read by `ContentTypes` and `syncContentTypes`; forms in `classification` (`checkDescription` shared with the categories); handlers and strict body patterns. Tests of 2.1 green.
- [x] 2.3 `offline-sync`: the scenario « A created type comes to every user with its description ».

## 3. Backend: merge and delete

- [x] 3.1 Failing tests: « A created type is merged into an active type », the changed scenarios of « A type merge is refused for fixed reasons, in a fixed order », of « The tombstone of a merged or deleted type keeps no content », of the bodies and of « Managing types needs the token… »; every scenario of « Only an empty type… », « Deleting a type is repeatable », « The key of a type deleted by hand is free at once »; `createContentType` and `deleteContentType` in `operations_test.go` and in the isolation sweep.
- [x] 3.2 `ErrTypeHasTemplate`, `ErrTypeNotEmpty`, `store.DeleteContentType` (D4), `MergeContentType` (D5); `reviveType`, `checkType` and `insertProposedType` (D3); `ErrTypeNotProposed` and its problem removed; handler; logs `create content type` and `delete content type`, ids only. Tests of 3.1 green.
- [x] 3.3 `offline-sync`: « A type deleted then created again comes alive only ».

## 4. Backend: what the AI sees

- [x] 4.1 Failing tests: the three new scenarios of « The référentiel lists types and categories… » (private item, reason never sent, same bytes without a description); the request of an eval case is byte for byte the one of `main`.
- [x] 4.2 `Referentiel` (D6). `docs/prompt/system-prompt.md`, « Partie variable » only; `prompt-engineer` reads it; `make generate` leaves `prompt.gen.json` unchanged. No paid run. Read by `prompt-engineer` on 22 December 2026: favourable, nothing to change.
- [x] 4.3 `docs/spec-v1.md`: data model, table of the routes, « Types de contenu », « Écriture d'une réponse valide »; `docs/prompt/README.md` step 7 (a proposed key deleted by hand); `docs/dev/conventions-backend.md` (`internal/classification`, exception of the users read). `make check-backend`, `code-reviewer` on the slice, then the commit. Reviewed on 22 December 2026: nothing blocking, findings settled (a proposal takes back a key merged into a deleted type, D3).

# App

## 5. App: types in the shelves

- [x] 5.1 Failing tests: `classification-actions` (gestures of a row, the seven scenarios of the sheet, the three of the deletion, the tag prompt, the refusal) and `library-shelves` (« Nouveau type comes last… »); unit tests of `typeChanges.ts`, `menus.ts` and `confirmations.ts`.
- [x] 5.2 `createContentType` and `deleteContentType` in `useClassificationWrites`; `typeChanges.ts`, `TypeForm.tsx`, the two routes (D7); `typeActions`, `typeDeleteConfirmation`, `MergeTargetSheet`; the `type` branch of `renamePrompt.ts` removed. Tests green.
- [x] 5.3 `TypeList` with « Nouveau type », the creation row shared with `CategoryTree`. Tests green.
- [x] 5.4 `docs/spec-v1.md` (« Application mobile », rayons), `docs/dev/conventions-app.md` if a section lists the sheets. `make check-app`, `code-reviewer` and `/web-design-guidelines` on the slice. Read on 22 December 2026: findings settled; nothing found by the interface guidelines.
- [x] 5.5 The commit of the app.

## 6. Integration checks

- [x] 6.1 `make check` green; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` empty.
- [x] 6.2 `code-reviewer` on the whole diff, findings settled; `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 6.3 `main` merged into the branch; the numbers of the migration and of the contract checked against `main` and the open pull requests.
- [x] 6.4 `/opsx:archive` and the post-archive steps (E9-08 done, Purpose of `content-type-management`, `graphify update .`), committed as `chore(content-type-create)`.
- [x] 6.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
