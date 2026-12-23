# Changelog

All notable changes to **JSON Link** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.2.4] - 2026-12-23

### Added
- **Android Plurals & Arrays**: `<plurals>` and `<string-array>` items are imported as `name[one]` and `name[0]` keys and exported in their original form, in the app and `@jsonlink/mcp`.
- **Own Signaling Relay**: `VITE_SIGNALING_URLS` replaces the public relays, and the Cloudflare Worker now limits message size, message rate, topics, and connections, with an optional `ALLOWED_ORIGINS` list.
- **Package Publishing**: Added a workflow that publishes new package versions to npm, an install test for the packed packages, and Dependabot.

### Changed
- **`@jsonlink/vite-plugin` Keeps File Structure**: With `nested` unset, each locale file stays nested or flat as it is on disk. Set `nested: false` to get the previous flat output.
- **Live Collaboration Format**: Rooms now sync each cell separately. All participants need to reload the app to join the same room.

### Fixed
- **Devtool Data Loss**: Saving no longer empties locale files that contain a JSON syntax error, turns arrays and numbers into strings, fills missing keys with empty text, or deletes locale files the user did not remove.
- **Lost Collaboration Edits**: Edits to different languages of the same key are both kept, and `maxLength` and `contextUrl` are synced.
- **`@jsonlink/mcp` via npx**: The server now starts when it is launched through its bin link. `lint_translations` reads nested JSON, accepts empty cells, and resolves paths from `JSONLINK_WORKSPACE`.
- **Zawgyi False Positives**: `jsonlink lint` no longer reports Unicode words such as နေရာ as Zawgyi.
- **YAML Import & Export**: YAML is read with a full parser, so comments, escapes, folded text, and lists are handled. Exported values that need quotes now have them.
- **ICU Branches**: Branch text such as `one {Item}` is no longer reported as a variable.

### Security
- **OAuth Page Caching**: The service worker no longer caches `/api/` responses. The GitHub sign-in page, which contains an access token, was being stored; existing caches are deleted on update.

---

## [1.2.3] - 2026-12-17

### Added
- **Stateless GitHub OAuth Sign-In & Repository Picker**:
  - Added Cloudflare Pages Functions (`functions/api/github/status.js`, `functions/api/github/auth.js`, `functions/api/github/callback.js`) and a CSP-compliant external callback script (`public/github-oauth-callback.js`) for 1-click GitHub OAuth popup authentication using an `HttpOnly; SameSite=Lax; Secure` state cookie and constant-time state verification.
  - Added `fetchAuthenticatedUser`, `fetchUserRepositories`, and `openGitHubOAuthPopup` in `src/lib/github.ts`.
  - Updated `GitHubSyncModal` with a **Continue with GitHub** OAuth flow, `repo` / `public_repo` scope toggle, connected user banner, searchable Repository Picker dropdown, and preserved Personal Access Token (PAT) fallback.
- **Per-Project GitHub Sync Connections**:
  - Added non-secret `githubSync` metadata (`repo`, `branch`, `targetFolder`, `targetFormat`, `lastSyncedAt`) to `.jsonlink` project files, local drafts, and Recent Projects, while keeping auth tokens global and encrypted in the device vault.
  - Added a **Saved Project Connections** quick-switcher in `GitHubSyncModal`, a workspace header linked-repo pill, **Pre-PR Changes Preview** diff counts, remote newer-commit conflict warnings with **Re-Pull & Merge** into `DiffMergeModal`, and an **Only include Approved keys** PR filter.
- **Multi-Provider AI Translation (OpenRouter, Gemini, Ollama, Custom)**:
  - Added provider selection in `AiTranslateModal` and `src/lib/openrouter.ts` supporting OpenRouter, Google Gemini OpenAI-compatible API, local Ollama (`http://localhost:11434/v1`), and custom OpenAI-compatible endpoints.
- **Per-Key Character Limits (`maxLength`) & Visual Context Links (`contextUrl`)**:
  - Added optional `maxLength` and `contextUrl` (Figma/screenshot links) per key in `AddKeyDialog` and `SpreadsheetTable` row actions, inline character-count badges, clickable context links, and `max-length` warnings in the QA Linter.
- **1-Click Translation Memory Auto-Fill**:
  - Added `autoFillMissingFromMemory` and an **Auto-Fill Missing** button in `TranslationMemoryModal` to populate empty cells from exact TM matches with zero AI cost.
- **Source Code Key Scanner (`jsonlink lint --scan`), CI Template (`init --ci`) & MCP Parity**:
  - Added `--scan <srcDir>` to `@jsonlink/vite-plugin` CLI and `scanDir` + `maxLength` checks to `@jsonlink/mcp` `lint_translations`, plus `init --ci` to scaffold `.github/workflows/jsonlink-lint.yml`.
- **OAuth, GitHub Client & App Smoke Test Coverage**:
  - Added unit tests in `functions/__tests__/githubOAuth.test.mjs`, `src/lib/__tests__/github.test.ts`, `src/components/__tests__/GitHubSyncModal.test.tsx`, `mcp/src/__tests__/mcp.test.ts`, and `src/__tests__/appSmokeFlows.test.tsx`.

### Fixed
- **Local AI CSP Allowance**: Updated `public/_headers` `connect-src` to allow `http://localhost:*` and `http://127.0.0.1:*` so local Ollama / LM Studio endpoints work in production deployments.
- **Export Metadata Preservation**: Preserved per-project `githubSync` metadata when exporting `.jsonlink` files via `SaveProjectModal`, `ExitConfirmDialog`, and `ShareModal`.

---

## [1.2.2] - 2026-12-07

### Added
- **Direct Drop & GitHub Sync XLIFF/PO Parity**: Added `.xlf`/`.xliff` and `.po`/`.pot` support to workspace drag-and-drop (`handleDirectFiles`) and `GitHubSyncModal` (Pull parsing and Push/PR generation).
- **ICU `select`/`selectordinal` Evaluation & Builder Hydration**: Upgraded `evaluateIcuMessage` with balanced-brace branch parsing for `plural`, `selectordinal`, and `select`, and hydrated `IcuBuilderModal` directly from existing cell expressions on open.
- **Automated Test & DX Baseline**: Added unit and middleware security test suites for `@jsonlink/mcp` (`mcp/src/__tests__/mcp.test.ts`) and `@jsonlink/vite-plugin` (`plugin.test.ts`), added a unified `npm run verify` script, and created root `AGENTS.md`.

### Changed
- **Performance & Bundle Splitting**: Conditionally mounted all 23 lazy modals and guarded closed-modal `useMemo` scans; lazy-loaded `vendor-collab` (`yjs`/`y-webrtc`) via `collabMeta.ts` and split `vendor-react`; debounced draft persistence (500ms + `visibilitychange`/`pagehide` flush); batched `upsertMemoryEntries` with incremental IndexedDB writes; memoized `SpreadsheetTable` missing counts and key lookups; coalesced Yjs remote sync via `afterTransaction`.
- **CI, Dependencies & Marketing Pages**: Expanded `.github/workflows/ci.yml` to run `oxlint` and all subpackage builds (`mcp`, `vite-plugin`, `create-jsonlink`), untracked stale `packages/vite-plugin/client/` artifacts, removed unused `playwright-core`, declared `ws` explicitly, and updated Landing, About, and package READMEs.

### Fixed
- **AI Translate Glossary & Error Reporting**: Fixed `openrouter.ts` to format `GlossaryEntry[]` via `formatGlossaryForPrompt` instead of `Object.entries()`, forwarded stored glossary rules and `item.description` context notes from `AiTranslateModal`, stopped item-by-item retry loops on fatal 401/402/403 responses, and surfaced errors instead of closing silently.
- **`@jsonlink/mcp` Zawgyi & JSON Parsing**: Replaced truncated `mcp/src/tools.ts` conversion rules with the full Rabbit engine (`mcp/src/myanmarFont.ts`) and prioritized JSON parsing in `read_translations` before XML/PO sniffing.
- **Parser Edge Cases**: Required plain-object child values for `isMultiLangRoot` so flat JSON files with 2-letter keys (`{"ok":"OK","no":"No"}`) never import 0 keys, and fixed single-pass backslash unescaping (`\\n`) in `.strings` and `.po` parsers.

### Security
- **Vite Dev Server Hardening**: Enforced `Content-Type: application/json`, same-origin `Origin`/`Host`/`Sec-Fetch-Site` checks, and a 10 MB body limit on `POST /__jsonlink/api/locales`; validated `isValidLanguageCode` and directory containment in `writeLocalesToDisk`; serialized `generateI18nTs` and `window.__JSONLINK_DEV_MODE__` safely; added symlink-aware containment in static/font serving; removed external Google Fonts and inline `onclick` XSS vectors from `dashboardHtml.ts`.
- **`@jsonlink/mcp` & Export Hardening**: Confined `isSafeFilePath` to `JSONLINK_WORKSPACE`/`cwd`, replaced `[\s\S]*?` XML regexes with a linear tag scanner, added prototype-pollution guards to `mcp/src/tools.ts` `unflattenObject`, neutralized CSV formula triggers (CWE-1236) in `exporter.ts`, and sanitized XLIFF/PO/ZIP metadata.

---

## [1.2.1] - 2026-12-06

### Security
- **Polynomial ReDoS Remediation (CWE-1333 / Code Scanning #16)**: Eliminated overlapping `\s*[^}]+` backtracking in the formatted ICU placeholder regex (`(?:,[^{}]+)?`) across `@jsonlink/vite-plugin` (`packages/vite-plugin/src/lint.ts`), `@jsonlink/mcp` (`mcp/src/tools.ts`), and the core AST engine (`src/lib/translationEngine.ts`), preventing quadratic backtracking on unclosed ICU strings and adding linear-time regression tests.

---

## [1.2.0] - 2026-12-06

### Added
- **Dedicated Changelog Page (`/changelog`)**: Added a dedicated release history view powered directly by `CHANGELOG.md`, featuring category filters (`All`, `Added`, `Changed`, `Fixed`, `Security`), quick version jump links, and full SEO prerendering.
- **Optional Extra-Placeholder Variable Warnings** (suggested by [@JonathanOwenTJ](https://github.com/JonathanOwenTJ) in [Discussion #15](https://github.com/pyaephyomaungdev/json-link/discussions/15#discussioncomment-20000919)):
  - Updated `validateVariables` to populate `extraVariables` for unexpected placeholders in target translations (including when the source string has no placeholders), while keeping `isValid` tied strictly to missing source variables.
  - Surfaced extra placeholders as non-blocking warnings across the Spreadsheet grid (`Extra {var}` badge), QA Linter modal, Quality Scorecard modal, `@jsonlink/vite-plugin lint` CLI, and `@jsonlink/mcp` (`validate_variables` and `lint_translations`).
  - Added an opt-out **"Ignore extra variable warnings"** toggle in the UI (persisted in `localStorage`), `--ignore-extra-vars` in the CLI, and `ignoreExtraVariables` in the MCP tool and linter API, along with regression tests for missing, extra, and reordered placeholders.
- **Pre-Import Flattened Key Collision Warnings** (suggested by [@chcbz](https://github.com/chcbz) in [Discussion #15](https://github.com/pyaephyomaungdev/json-link/discussions/15#discussioncomment-20171052)):
  - Added RFC 6901 JSON Pointer tracking in `flattenObjectWithCollisions`, `parseJsonFileWithReport`, and `collectKeyCollisions` to detect when distinct JSON paths (such as `/checkout/title` and `/checkout.title`) collapse to the same flattened key (`checkout.title`), both within a single file and across multiple staged JSON files for the same language.
  - Added a `KeyCollisionWarningPanel` in `ImportModal` and `DiffMergeModal` listing each colliding key, its exact JSON Pointer source paths, values, and which entry is `kept` vs. `overwritten`.
  - Direct file drops/opens into an empty workspace now open the **Import Preview — Flattened Key Collisions** dialog before creating the workspace when collisions are detected.
  - Extended flattened-key collision detection and RFC 6901 pointer reporting to YAML imports (`parseYamlFileWithReport`).
- **Nested Export Key Conflict Warning**: Added `detectNestedKeyConflicts` and an actionable warning banner in `ExportModal` (with a one-click **Switch to Flat** action) when exporting nested JSON/YAML containing both a parent key (`checkout`) and child keys (`checkout.title`), and hardened `unflattenObject` so parent leaf values cannot overwrite nested subtrees.
- **CLI & MCP Placeholder Extractor Parity**: Upgraded `extractPlaceholders` in `@jsonlink/vite-plugin` and `extractVariables` in `@jsonlink/mcp` to match the core engine across Mustache (`{{var}}`), printf (`%s`, `%1$s`, `%(user)s`), positional (`$1`), formatted ICU (`{amount, number, currency}`), and ICU plural `#` tokens.
- **XLIFF 1.2 & 2.0 Bidirectional Support**: Complete parser and generator for `.xlf` and `.xliff` translation formats, preserving translation unit IDs, sources, targets, and developer comments for professional CAT tools.
- **GNU gettext PO / POT Support with Developer Key Round-Tripping**: Full parser (`parsePoFile`) and generator (`generatePo`) supporting multi-line strings, escaped sequences, and preserving developer keys via `#: ${item.key}` reference comments.
- **Non-Destructive CRDT Positional Array Diffing (`syncYArray`)**: Replaced full array recreation (`delete(0, len)`) with targeted O(N) common prefix/suffix positional diffing across Yjs `yKeys` and `yLanguages` arrays, eliminating race conditions and duplicate keys during concurrent live collaboration.
- **ICU MessageFormat Plural `#` Token Support**: Balanced brace depth detection and tokenization for nested `#` number substitution placeholders inside ICU `plural` and `selectordinal` expressions. Added QA linter verification flagging when target translations omit `#`.
- **Visual ICU Message Builder Modal**: Interactive builder dialog accessible from cell context menus, enabling visual creation of plural and select branches with live preview and parameter inputs.
- **Keyboard Shortcuts Modal (`⌘/` / `Ctrl+/`)**: Quick reference dialog cataloging all navigation, editing, formatting, and file synchronization shortcuts.
- **IndexedDB Non-Extractable CryptoKey Vault (v2)**: High-security storage for OpenRouter API keys and GitHub PATs using device-local Web Crypto `AES-GCM` keys persisted in IndexedDB, completely removing dependence on origin seeds.
- **Monotonic Draft Timestamp Reconciliation (`pickNewerDraft`)**: Smart reconciliation between IndexedDB and localStorage based on `updatedAt` timestamps, preventing stale draft restoration upon storage quota limits.
- **Self-Hosted Zero-Telemetry WebFonts**: Integrated self-hosted `IBM Plex Sans` and `Noto Sans Myanmar` WOFF2 fonts with `font-display: swap`, removing Google Fonts CDN network calls.
- **MCP Server Format Parity (@jsonlink/mcp)**: Added `.xlf`, `.xliff`, `.po`, and `.pot` file extensions to `ALLOWED_FILE_EXTENSIONS`, with native parsing in `read_translations` and export formats `'xliff'` and `'gettext-po'` in `export_bundle`.

### Changed
- **Initial Bundle Code-Splitting**: Converted `LandingPage` to a lazy-loaded dynamic import in `src/App.tsx`, reducing primary JavaScript bundle size from 609 kB to 577 kB.
- **Figma-Grade Follow Camera Tracking**: Smooth follow banner, Esc exit, manual scroll break, and peer disconnect handling in live collaboration follow mode.
- **Consolidated Toolbar Quality Tools**: Streamlined navigation header by integrating Quality Scorecard and Linter badges into the unified Tools dropdown.
- Expanded test suite to 70 test files and 584 passing tests (100% Vitest pass rate, 0 oxlint warnings).

### Security
- **Dependabot & `npm audit` Remediation**: Updated `package-lock.json` dependencies to resolve all 13 reported advisories (`0` remaining `npm audit` vulnerabilities):
  - `vite` `6.4.3` → `6.4.6` (including `launch-editor` Windows/CLI/middleware fixes)
  - `vitest` & `@vitest/mocker` `5.0.0` → `5.1.2`
  - `undici` `8.10.2` → `8.14.1`
  - `source-map-js` `1.2.1` → `1.3.0`
  - `minimatch` `10.2.6` → `11.0.10`
  - `brace-expansion` `5.0.9` → `5.1.2`
  - `cross-spawn` `7.0.6` → `7.1.2`
  - `ws` `8.21.3` → `8.23.1`

---

## [1.1.0] - 2026-09-19

### Added
- **Serverless WebRTC Live Collaboration**: Instant multi-user co-authoring powered by Yjs Conflict-Free Replicated Data Types (CRDT) and direct WebRTC DataChannels (`useCollabSession`), using lightweight signaling relays for initial connection negotiation.
- **Optional End-to-End Room Encryption (E2EE)**: Client-side AES-GCM 256-bit encryption derived via PBKDF2-SHA256 (100,000 iterations) from optional room passwords. Open rooms remain unencrypted for frictionless sharing.
- **Segmented Room Identifiers**: Human-friendly 3-4-3 segmented room format (`yfq-khjt-efn`) with canonical hyphenated room codes and smart alphanumeric normalization.
- **Live Peer Awareness & Follow Mode**: Deterministic 12-color avatar palette, peer initials badges, real-time active cell cursor markers, and one-click Follow Mode viewport synchronization.
- **Figma-Style Live Multiplayer Cursors**: Fluid real-time peer pointer tracking (~33fps over WebRTC DataChannels) with colored SVG pointers, name badges, and native sticky header z-index layering.
- **Project Name Metadata Synchronization**: Multi-user real-time synchronization of project names across all active peers via Yjs metadata.
- **Multi-Stage Collab Dialog**: Redesigned `CollabPinDialog` with 3 dedicated modal screens (PIN Input, Connecting with spinner, and Authentication Failed with auto-focus "Try Again").
- **Spreadsheet DOM Virtualization (`useVirtualRows`)**: Zero-dependency windowing hook rendering 5,000+ keys with sub-500 active DOM elements at 60fps.
- **Bounded AI Translation Batching**: Added `chunkArray` (size 25) and bounded concurrency in OpenRouter translation engine to eliminate token limit overflows.

### Fixed
- **False-Alarm PIN Error**: Resolved stale error persistence when opening collaboration links without keys.
- **Premature Workspace Activation**: Gated guest workspace activation until remote translation items or peers are verified, preventing empty grid states on join.
- **Host Session Protection**: Host nodes now emit `{ type: 'auth-rejected' }` signaling messages instead of dropping sessions when receiving undecryptable guest packets.
- **Modal Focus Ring Elimination**: Removed Chromium default white focus ring on dialog containers via `outline-none focus:outline-none ring-0`.
- **Fail-Closed Security**: Prevented unencrypted plaintext GitHub token storage when encryption fails.
- **Accessibility Remediation**: Resolved 100+ a11y lint warnings across table divider handles, keyboard handlers, and modal form attributes.

### Changed
- Test suite expanded to 60 test files and 456 passing tests (100% Vitest pass rate).
- Complete zero-warning codebase compliance across 155 files with 128 oxlint rules.

---

## [1.0.0] - 2026-09-01

### Added
- Initial public release of JSON Link.
- Zero-backend spreadsheet studio with edge-to-edge grid and keyboard navigation.
- Two-way disk synchronization via File System Access API with instant Vite HMR.
- AST Tokenizer with ICU MessageFormat, Mustache, and Printf variable protection.
- Rabbit Zawgyi ⇄ Unicode transcoding engine.
- Model Context Protocol (MCP) server for Cursor, Claude Desktop, and Antigravity.
- Multi-platform export (Web JSON, Flutter ARB, iOS Strings, Android XML, TypeScript, Excel, CSV, YAML).
- Client-side zero-knowledge encrypted URL fragment sharing (`#share=...`).
