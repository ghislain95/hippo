# Tasks

## 1. Framing

- [x] 1.1 RG-135 in `docs/metier.md`, ADR-0049, proposal, spec delta `edition-widget`, design, tasks; commit `docs(ios-widget)`

## 2. Swift package and target

- [ ] 2.1 `app/targets/Package.swift`: library `WidgetCore` (`widget/Core`) and test target `WidgetCoreTests`
- [ ] 2.2 `app/targets/widget/expo-target.config.js` (type `widget`, `.widget`, colours, no entitlements) and versioned `Info.plist` (design D2)
- [ ] 2.3 `with-share-config.js` writes `targets/widget/BuildConfig.generated.swift` too; `.gitignore`; plugin tests (design D3)
- [ ] 2.4 `make ipa` script fails without `PlugIns/HippoWidget.appex`

## 3. Core, tests first (`swift test`)

- [ ] 3.1 Tests: configuration (scenario « Versioned configuration of the widget target »), decoding against the bundled contract
- [ ] 3.2 Tests: which edition and the awaited line (Paris time), unread count, listed events, overlines
- [ ] 3.3 Tests: texts of each state and size, ages, links, refresh schedule
- [ ] 3.4 Tests: fetch plan (edition asked only when needed, states from the list, 401, failures), requests, snapshot round trip and unreadable file
- [ ] 3.5 Implement `widget/Core` until every test passes

## 4. Extension

- [ ] 4.1 `HippoWidgetBundle`, `EditionWidget` (TimelineProvider: snapshot, fetch, `.after(next)`), `EditionFetcher`
- [ ] 4.2 `EditionWidgetView`: small and medium, links, accessibility, colours (design D6, D9)

## 5. App

- [ ] 5.1 Test then code: `SyncProvider` asks `ExtensionStorage.reloadWidget()` when the app goes to the background

## 6. Checks

- [ ] 6.1 `make check` (with `make check-swift`), `make build-ios-sim`
- [ ] 6.2 `code-reviewer` on the diff; fix 🛑 and 🔴
- [ ] 6.3 Simulator iPhone 18 Pro: widget in the gallery, small and medium, light and dark, against the local backend; the two links with `xcrun simctl openurl`; record the link form in design D7
- [ ] 6.4 `/opsx:verify`

## 7. Docs and merge

- [ ] 7.1 `doc-keeper`: glossary (widget de l'édition), `docs/spec-v1.md`, `docs/dev/conventions-app.md` (Swift of the extensions), `app/CLAUDE.md`, `docs/runbook-ios.md` (3 App IDs, adding the widget), backlog E8-08 and « Plus tard », `docs/metier.md` § roadmap
- [ ] 7.2 `/opsx:archive`, post-archive, `chore(ios-widget)` commit
- [ ] 7.3 `/dod-check`, push, PR, Auto-fix, merge
