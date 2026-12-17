<div align="center">
  <img src="public/icon-512.svg" width="84" height="84" alt="JSON Link Logo" />
  <h1>JSON Link</h1>
  <p><strong>Translate your app without breaking it.</strong></p>
  <p>An in-browser spreadsheet for JSON, Flutter ARB, Android XML, iOS .strings, Excel, and CSV. Placeholders like <code>{count}</code> and <code>%1$s</code> stay locked as chips.</p>

  <p>
    <a href="https://json-link.pages.dev/">Live app</a>
    ·
    <a href="#quickstart">Quickstart</a>
    ·
    <a href="#why-json-link">Why JSON Link?</a>
  </p>

  <p>
    <a href="https://github.com/pyaephyomaungdev/json-link/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/pyaephyomaungdev/json-link/ci.yml?style=for-the-badge&label=CI" alt="CI status" /></a>
    <a href="https://www.npmjs.com/package/create-jsonlink"><img src="https://img.shields.io/npm/v/create-jsonlink?style=for-the-badge&logo=npm&color=CB3837" alt="npm version" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/pyaephyomaungdev/json-link?style=for-the-badge" alt="License" /></a>
    <a href="https://json-link.pages.dev/"><img src="https://img.shields.io/badge/live_demo-json--link.pages.dev-blue?style=for-the-badge" alt="Live demo" /></a>
  </p>
</div>

<!-- TODO: record a real demo and save it as docs/demo.gif. Do not commit a fabricated GIF.
     When that file exists, replace the screenshot below with:
     <img src="docs/demo.gif" alt="JSON Link translating a locale file with placeholders locked" />
-->

<p align="center">
  <img src="public/update-web.png" alt="JSON Link spreadsheet with locale columns" width="100%" style="border-radius: 12px; border: 1px solid #334155; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);" />
</p>

---

## <a id="quickstart"></a><img src=".github/assets/icons/zap.svg" width="22" height="22" align="absmiddle" /> Quickstart

### Three ways to use it

**1. Web app.** Open [json-link.pages.dev](https://json-link.pages.dev/) and drop in locale files. Parsing stays in the browser.

**2. Vite devtool.** In a Vite project:

```bash
npx create-jsonlink
```

That patches `jsonLink()` into `vite.config.ts` and scaffolds `src/locales/`. Run the app and open `http://localhost:5173/__jsonlink`. `npx create-jsonlink my-app` scaffolds a new React + Vite project with the same devtool route.

**3. MCP server.** For Cursor, Claude Desktop, or another MCP client:

```bash
npx -y @jsonlink/mcp
```

```json
{
  "mcpServers": {
    "json-link": {
      "command": "npx",
      "args": ["-y", "@jsonlink/mcp"]
    }
  }
}
```

---

## <a id="why-json-link"></a><img src=".github/assets/icons/layers.svg" width="22" height="22" align="absmiddle" /> Why JSON Link?

| Capability | Google Sheets / Excel | Cloud SaaS ($50–$400/mo) | JSON Link (Open Source) |
| :--- | :--- | :--- | :--- |
| **Interpolation Safety** (`{user}`, `%s`) | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> Translators corrupt variables | <img src=".github/assets/icons/alert.svg" width="16" height="16" align="absmiddle" /> Complex regex setups | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Visual chips & live linter** |
| **Local Disk Sync & HMR** | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> Manual export & copy-paste | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> CLI polling / webhooks | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Direct disk write (`Cmd+S`) with instant Vite HMR** |
| **Developer Overhead** | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> Heavy glue scripts | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> Vendor lock-in & SDK bloat | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **~120-line reactive client, 0 external runtime deps** |
| **AI Translation (BYOK)** | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> None | <img src=".github/assets/icons/alert.svg" width="16" height="16" align="absmiddle" /> High per-token markup | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Direct OpenRouter (Gemini, Claude, DeepSeek)** |
| **P2P Live Collaboration** | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> No real-time co-authoring | <img src=".github/assets/icons/alert.svg" width="16" height="16" align="absmiddle" /> Requires paid cloud seats ($15–$50/seat) | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **WebRTC DataChannels + Yjs CRDT (signaling relay to connect; optional AES-GCM E2EE)** |
| **Data Privacy & Storage** | <img src=".github/assets/icons/alert.svg" width="16" height="16" align="absmiddle" /> Plaintext on external cloud | <img src=".github/assets/icons/alert.svg" width="16" height="16" align="absmiddle" /> Third-party server hosting | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Runs in the browser with no JSON Link backend; AES-GCM is opt-in for share links and `.jsonlink` files** |
| **AI Coding Assistant Tools** | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> None | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> None | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Native Model Context Protocol (MCP) server** |
| **Myanmar Font Support** | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> Garbled Zawgyi rendering | <img src=".github/assets/icons/x.svg" width="16" height="16" align="absmiddle" /> Unsupported | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Heuristic Rabbit Zawgyi ⇄ Unicode converter** |
| **Pricing** | Free with manual friction | Expensive recurring seat fees | <img src=".github/assets/icons/check.svg" width="16" height="16" align="absmiddle" /> **Free forever (MIT License)** |

---

## <img src=".github/assets/icons/box.svg" width="22" height="22" align="absmiddle" /> Core Ecosystem

| Package | npm | Role |
| :--- | :--- | :--- |
| **[`create-jsonlink`](packages/create-jsonlink/)** | `npm create jsonlink` | Zero-setup project starter and existing repo initializer |
| **[`@jsonlink/vite-plugin`](packages/vite-plugin/)** | `npm i -D @jsonlink/vite-plugin` | Vite dev middleware serving `/__jsonlink` with direct disk synchronization |
| **[`@jsonlink/mcp`](mcp/)** | `npx -y @jsonlink/mcp` | stdio JSON-RPC 2.0 MCP server for Cursor, Claude Desktop, and Antigravity |

---

## Feature Tour

<details>
<summary><strong><img src=".github/assets/icons/table.svg" width="18" height="18" align="absmiddle" /> 1. Authentic Spreadsheet Grid & Keyboard Navigation</strong> (Click to expand)</summary>

* **Edge-to-Edge Grid**: Full viewport spreadsheet with zero outer margins, clean gridlines, row numbers (`1, 2, 3...`), and column letters (`A, B, C...`).
* **Zero-Dependency DOM Virtualization (`useVirtualRows`)**: Smooth 60fps windowing engine rendering 5,000+ translation keys with sub-500 active DOM elements and zero typing input lag.
* **Freeze Panes**:
  * Sticky Top: Headers stay pinned during vertical scrolling.
  * Freeze Left: Key column stays fixed while scrolling horizontally across languages.
  * Custom Pinning: Pin any language column with 1 click from the header dropdown.
* **Formula Bar (`fx`)**: Inspect active cell coordinates (e.g., `B14 [en]`) with full-width multiline editing.
* **Keyboard Navigation**: Familiar Excel arrow keys (`↑`, `↓`, `←`, `→`), `Tab` / `Shift+Tab` cell jump, and `Enter` to commit and advance.
* **1-Click Revert Chip (`↺`)**: Modified or newly translated cells show an interactive rollback chip to revert back to disk/imported state.
* **Multi-Cell Copy & Paste**: Paste tab-separated or newline-delimited text from Google Sheets or Excel seamlessly.
* **Time Machine**: 50-step historical snapshot engine (`Cmd+Z` / `Cmd+Shift+Z`).

</details>

<details>
<summary><strong><img src=".github/assets/icons/shield.svg" width="18" height="18" align="absmiddle" /> 2. AST Tokenizer & Real-time QA Consistency Linter</strong> (Click to expand)</summary>

* **Token Protection Engine**: Automatically tokenizes interpolation variables into indestructible visual chips:
  * ICU MessageFormat: `{name}`, `{count, plural, one{# item} other{# items}}`
  * Mustache / Handlebars: `{{username}}`, `{{total}}`
  * Printf syntax: `%s`, `%1$s`, `%(user)d`
  * Positional variables: `$1`, `$2`
* **Real-time QA Linter**:
  * **Missing Variables**: Flags any translation missing variables present in source strings.
  * **Whitespace Cleaner**: 1-click "Fix All Whitespace" trims leading/trailing spaces across all keys.
  * **Text Expansion Warning**: Highlights translations exceeding 2.5x source length to prevent mobile UI button clipping.
  * **Untranslated & Duplicate Detector**: Pinpoints identical strings and unmigrated keys.
  * **Jump to Cell**: Click any issue row in the linter modal to automatically select and focus that cell in the grid.

</details>

<details>
<summary><strong><img src=".github/assets/icons/refresh.svg" width="18" height="18" align="absmiddle" /> 3. Two-Way Disk Synchronization & Instant Vite HMR</strong> (Click to expand)</summary>

* **Native File System Access API**: Connects directly to local folders (`src/locales/` or `assets/l10n/`).
* **Instant Disk Sync**: Press `Cmd+S` or `Ctrl+S` — changes write directly to `.json` files on your local drive with zero download prompts.
* **Zero Production Overhead**: The devtool runs exclusively in `vite dev` (`apply: 'serve'`). In production builds (`npm run build`), zero runtime bytes from JSON Link are bundled.
* **Live Type Generation**: Every disk save regenerates `translations.d.ts` with strict TypeScript literal union types.

</details>

<details>
<summary><strong><img src=".github/assets/icons/bot.svg" width="18" height="18" align="absmiddle" /> 4. Model Context Protocol (MCP) Server for AI Assistants</strong> (Click to expand)</summary>

Connects directly to **Claude Desktop**, **Cursor**, **Windsurf**, and **Google Antigravity** via stdio JSON-RPC 2.0:

* `validate_variables`: Verifies interpolation token integrity across files.
* `convert_zawgyi`: Lossless Rabbit encoding conversion.
* `lint_translations`: Automated headless QA audit for CI or chat prompts.
* `read_translations`: Unified parser across JSON, ARB, XML, Strings, YAML, and CSV.
* `export_bundle`: Multi-platform code generation.

**Configuration in `.cursor/mcp.json` or Claude Desktop:**
```json
{
  "mcpServers": {
    "json-link": {
      "command": "npx",
      "args": ["-y", "@jsonlink/mcp"]
    }
  }
}
```

</details>

<details>
<summary><strong><img src=".github/assets/icons/lock.svg" width="18" height="18" align="absmiddle" /> 5. Zero-Knowledge E2EE Sharing & Team Handoff (.jsonlink)</strong> (Click to expand)</summary>

* **Zero-Storage URL Fragment Sharing (`#share=...`)**:
  * Entire multi-language workspace states are compressed in-browser via DEFLATE (`pako`) and encoded into the URL hash fragment.
  * Zero server storage, zero database overhead. Plaintext data never transits an intermediary server.
* **Client-Side AES-GCM 256-bit Password Encryption**:
  * Optional password protection using PBKDF2-SHA256 (100,000 iterations), 16-byte cryptographic salt, and 12-byte IV.
  * Available across URL shares, standalone `.jsonlink` file backups, and workspace exit guards.
* **Automated Decryption Dialog**: Opening an encrypted URL triggers password prompts with cryptographic authentication tag verification.

</details>

<details>
<summary><strong><img src=".github/assets/icons/globe.svg" width="18" height="18" align="absmiddle" /> 6. Lossless Myanmar Zawgyi ⇄ Unicode Engine</strong> (Click to expand)</summary>

* **Heuristic Font Detector**: Analyzes text ordering, vowel markers, and medials to automatically detect legacy Zawgyi encoding.
* **Warning Header Badges**: Displays a Zawgyi warning pill on affected language columns.
* **Rabbit Transcoder**:
  * **Zawgyi → Unicode**: One-click conversion reordering syllables to international Myanmar Unicode standards.
  * **Unicode → Zawgyi**: Transcodes clean Unicode back to Zawgyi for testing on legacy Android forks.

</details>

<details>
<summary><strong><img src=".github/assets/icons/download.svg" width="18" height="18" align="absmiddle" /> 7. Universal Multi-Platform Exporters</strong> (Click to expand)</summary>

One-click multi-format bundle exporter transpiling simultaneously into:
* **Web & Next.js**: `locales/{lang}.json` (flat or nested)
* **Flutter**: `flutter-l10n/app_{lang}.arb` (preserves `@key` descriptions & placeholders)
* **iOS / Xcode**: `ios-strings/{lang}.lproj/Localizable.strings` (with C-style comments)
* **Android**: `android-res/values-{lang}/strings.xml` (with XML resource comments)
* **TypeScript**: `translations.d.ts` (strict type-safe unions)
* **Spreadsheets**: Excel `.xlsx` (auto-sized columns) and UTF-8 BOM `.csv`
* **Server**: YAML `.yaml`

</details>

<details>
<summary><strong><img src=".github/assets/icons/git-pull-request.svg" width="18" height="18" align="absmiddle" /> 8. GitHub Branch Discovery & Automated Pull Requests</strong> (Click to expand)</summary>

* **Zero-Setup Client-Side Sync**: Connects to public or private repositories using a GitHub Personal Access Token (stored only in browser `localStorage`).
* **Git Tree Locales Discovery**: Recursively scans repo branches to detect existing localization files (`locales/`, `i18n/`, `values-*/`, etc.).
* **Automated Feature Branch & PR Creation**: Commits updated translations to a dedicated branch (`jsonlink/translations-...`) and opens a Pull Request with a clear markdown diff summary.
* **Safety Guardrails**: Security filters permanently block read/write operations outside translation paths (e.g., blocking `src/`, `.env*`, `.github/`).

</details>

<details>
<summary><strong><img src=".github/assets/icons/users.svg" width="18" height="18" align="absmiddle" /> 9. Serverless WebRTC Live Collaboration & Peer Awareness</strong> (Click to expand)</summary>

* **Peer Data over WebRTC**: Multi-user co-authoring powered by Yjs Conflict-Free Replicated Data Types (CRDT) and direct WebRTC DataChannels. Public/local signaling relays are used solely for initial peer handshakes; all keystrokes and translation edits stream peer-to-peer with zero server storage.
* **Optional End-to-End Encryption (E2EE)**: Setting an optional room password derives 256-bit AES-GCM encryption keys using client-side PBKDF2-SHA256 (100,000 iterations). When enabled, document updates and awareness messages are completely unreadable to intermediary signaling relays. Open rooms without a PIN remain unencrypted for instant frictionless sharing.
* **Human-Friendly Room IDs**: Canonical hyphenated 3-4-3 segmented room format (e.g., `yfq-khjt-efn`) with smart alphanumeric normalization.
* **Live Peer Awareness & Follow Mode**: Real-time cursor coordinates with deterministic peer palette assignment (12 distinct colors), user avatar initials badges, and one-click viewport jump to follow collaborator selections.
* **Figma-Style Live Multiplayer Cursors**: Ultra-fluid ~33fps mouse pointer tracking with high-contrast colored arrow pointers (↖) and peer name pill badges. Pointers are mapped to spreadsheet canvas coordinates, automatically fade after 3 seconds of inactivity, and cleanly slide underneath sticky table headers when scrolling.
* **Full Data Sync & Independent Filter Views**: Synchronizes translation cells, developer context notes, review statuses (Draft/Needs Review/Approved), and project metadata in real time, while keeping personal filter views (namespace, search, missing keys) independent per peer so collaborators never disrupt each other's focus.
* **Dedicated Multi-Stage Auth Modals**: Clean separate screens for PIN entry, connection loading with spinner, and authentication failure recovery with auto-focused "Try Again".

</details>

---

## <img src=".github/assets/icons/code.svg" width="22" height="22" align="absmiddle" /> Developer Integration (React + Vite)

JSON Link provides an ultra-lightweight, zero-dependency reactive client loader (`i18n.ts`):

```tsx
// src/App.tsx
import { useTranslation } from './locales/i18n';

export function App() {
  const { t, language, setLanguage, languages } = useTranslation();

  return (
    <div>
      {/* Type-safe key autocomplete with variable interpolation */}
      <h1>{t('app.title')}</h1>
      <p>{t('auth.welcome', { username: 'Developer' })}</p>

      {/* Reactive language switcher */}
      <div className="flex gap-2">
        {languages.map((lang) => (
          <button
            key={lang}
            className={language === lang ? 'active' : ''}
            onClick={() => setLanguage(lang)}
          >
            {lang === 'en' ? 'English' : 'မြန်မာ'}
          </button>
        ))}
      </div>
    </div>
  );
}
```

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { jsonLink } from '@jsonlink/vite-plugin';

export default defineConfig({
  plugins: [
    react(),
    jsonLink({
      localesDir: './src/locales',
      route: '/__jsonlink', // open devtool at http://localhost:5173/__jsonlink
    }),
  ],
});
```

---

## <img src=".github/assets/icons/shield.svg" width="22" height="22" align="absmiddle" /> Testing & Verification

```bash
npm test
```

CI runs that suite on every push and pull request to `main`. The status badge at the top of this file reads the live result.

---

## <img src=".github/assets/icons/terminal.svg" width="22" height="22" align="absmiddle" /> Local Development

```bash
# Clone the repository
git clone https://github.com/pyaephyomaungdev/json-link.git
cd json-link

# Install dependencies
npm install

# Start development server
npm run dev

# Run quality checks (Linter, Typecheck, Test suite)
npm run lint
npm run typecheck
npm test

# Build all packages (Web app, Vite Plugin, MCP Server, Starter CLI)
npm run build
npm run plugin:build
npm run mcp:build
npm run create:build
```

---

## <a id="changelog"></a><img src=".github/assets/icons/file-text.svg" width="22" height="22" align="absmiddle" /> Changelog

All notable changes to **JSON Link** are documented here and tracked in [CHANGELOG.md](CHANGELOG.md). The project adheres to [Semantic Versioning](https://semver.org/).

<details open>
<summary><strong><img src=".github/assets/icons/zap.svg" width="18" height="18" align="absmiddle" /> [1.2.3] - 2026-12-17 — GitHub OAuth, Per-Project Sync, Multi-Provider AI, Max Length &amp; Key Scanner</strong> (Latest Release)</summary>

#### Added
* **Stateless GitHub OAuth Sign-In & Repository Picker**: 1-click GitHub OAuth popup flow via Cloudflare Pages Functions (`/api/github/status`, `/api/github/auth`, `/api/github/callback`) with `HttpOnly; SameSite=Lax; Secure` state cookies, CSP-safe external callback script, `repo` / `public_repo` scope toggle, searchable Repository Picker, and preserved PAT fallback.
* **Per-Project GitHub Sync Connections**: Non-secret `githubSync` metadata (`repo`, `branch`, `targetFolder`, `targetFormat`, `lastSyncedAt`) persisted in `.jsonlink` files, local drafts, and Recent Projects, plus a **Saved Project Connections** quick-switcher, workspace header linked-repo pill, **Pre-PR Changes Preview** diff counts, remote newer-commit warnings with **Re-Pull & Merge** into `DiffMergeModal`, and **Only include Approved keys** PR filtering.
* **Multi-Provider AI Translation**: Support for OpenRouter, Google Gemini OpenAI-compatible API, local Ollama (`http://localhost:11434/v1`), and custom OpenAI-compatible endpoints in `AiTranslateModal`.
* **Per-Key Character Limits (`maxLength`) & Visual Context Links (`contextUrl`)**: Optional max-character limit and Figma/screenshot `contextUrl` in `AddKeyDialog` and `SpreadsheetTable` row actions, inline character-count badges, clickable context links, and `max-length` warnings in the QA Linter.
* **1-Click Translation Memory Auto-Fill**: **Auto-Fill Missing** in `TranslationMemoryModal` to populate empty cells from exact TM matches with zero AI cost.
* **Source Code Key Scanner (`jsonlink lint --scan`), CI Template (`init --ci`) & MCP Parity**: `--scan <srcDir>` flag in `@jsonlink/vite-plugin` CLI and `scanDir` + `maxLength` support in `@jsonlink/mcp` `lint_translations`, plus `init --ci` to scaffold `.github/workflows/jsonlink-lint.yml`.

#### Fixed
* **Local Ollama CSP & Export Metadata**: Allowed `http://localhost:*` and `http://127.0.0.1:*` in `public/_headers` `connect-src` for local AI providers, and preserved `githubSync` metadata when exporting `.jsonlink` files from Save, Exit, and Share modals.

</details>

<details>
<summary><strong><img src=".github/assets/icons/zap.svg" width="18" height="18" align="absmiddle" /> [1.2.2] - 2026-12-07 — XLIFF &amp; GNU gettext, CRDT Array Diffing, ICU Engine, Performance &amp; Security Hardening</strong> (Click to expand)</summary>

#### Added
* **XLIFF 1.2 & 2.0 Bidirectional Support**: Complete parser and generator for `.xlf` and `.xliff` translation formats, preserving translation unit IDs, sources, targets, and developer comments for professional CAT tools.
* **GNU gettext PO / POT Support with Developer Key Round-Tripping**: Comprehensive parser (`parsePoFile`) and generator (`generatePo`) supporting multi-line strings, escaped sequences, and preserving developer keys via `#: ${item.key}` reference comments.
* **Non-Destructive CRDT Positional Array Diffing (`syncYArray`)**: Replaced full array recreation (`delete(0, len)`) with targeted O(N) common prefix/suffix positional diffing across Yjs `yKeys` and `yLanguages` arrays, eliminating race conditions and duplicate keys during concurrent live collaboration.
* **ICU MessageFormat Plural `#` Token Support**: Balanced brace detection and tokenization for nested `#` number substitution placeholders inside ICU `plural` and `selectordinal` expressions. Added QA linter verification flagging when target translations drop `#`.
* **Visual ICU Message Builder Modal**: Interactive builder dialog accessible from cell context menus, enabling visual creation of plural and select branches with live preview and parameter inputs.
* **Keyboard Shortcuts Modal (`⌘/` / `Ctrl+/`)**: Quick reference dialog cataloging all navigation, editing, formatting, and file synchronization shortcuts.
* **IndexedDB Non-Extractable CryptoKey Vault (v2)**: High-security storage for OpenRouter API keys and GitHub PATs using device-local Web Crypto `AES-GCM` keys persisted in IndexedDB, completely removing dependence on origin seeds.
* **Monotonic Draft Timestamp Reconciliation (`pickNewerDraft`)**: Smart reconciliation between IndexedDB and localStorage based on `updatedAt` timestamps, preventing stale draft restoration upon storage quota limits.
* **Self-Hosted Zero-Telemetry WebFonts**: Integrated self-hosted `IBM Plex Sans` and `Noto Sans Myanmar` WOFF2 fonts with `font-display: swap`, removing Google Fonts CDN network calls.
* **MCP Server Format Parity (@jsonlink/mcp)**: Added `.xlf`, `.xliff`, `.po`, and `.pot` file extensions to `ALLOWED_FILE_EXTENSIONS`, with native parsing in `read_translations` and export formats `'xliff'` and `'gettext-po'` in `export_bundle`.

#### Changed
* **Initial Bundle Code-Splitting**: Converted `LandingPage` to a lazy-loaded dynamic import in `src/App.tsx`, reducing primary JavaScript bundle size from 609 kB to 577 kB.
* **Figma-Grade Follow Camera Tracking**: Smooth follow banner, Esc exit, manual scroll break, and peer disconnect handling in live collaboration follow mode.
* **Consolidated Toolbar Quality Tools**: Streamlined navigation header by integrating Quality Scorecard and Linter badges into the unified Tools dropdown.
* Test suite expanded to 71+ test files and 600+ passing tests (100% Vitest pass rate, 0 oxlint warnings).

</details>

<details>
<summary><strong><img src=".github/assets/icons/zap.svg" width="18" height="18" align="absmiddle" /> [1.1.0] - 2026-09-19 — WebRTC Live Collaboration, DOM Virtualization & E2EE</strong> (Click to expand)</summary>

#### Added
* **Serverless WebRTC Live Collaboration**: Instant multi-user co-authoring powered by Yjs Conflict-Free Replicated Data Types (CRDT) and direct WebRTC DataChannels (`useCollabSession`), using lightweight signaling relays for initial connection negotiation.
* **Optional End-to-End Room Encryption (E2EE)**: Client-side AES-GCM 256-bit encryption derived via PBKDF2-SHA256 (100,000 iterations) from optional room passwords. Open rooms remain unencrypted for frictionless sharing.
* **Segmented Room Identifiers**: Human-friendly 3-4-3 segmented room format (`yfq-khjt-efn`) with canonical hyphenated room codes and smart alphanumeric normalization.
* **Live Peer Awareness & Follow Mode**: Deterministic 12-color avatar palette, peer initials badges, real-time active cell cursor markers, and one-click Follow Mode viewport synchronization.
* **Figma-Style Live Multiplayer Cursors**: Fluid real-time peer pointer tracking (~33fps over WebRTC DataChannels) with colored SVG pointers, name badges, and native sticky header z-index layering.
* **Project Name Metadata Synchronization**: Multi-user real-time synchronization of project names across all active peers via Yjs metadata.
* **Multi-Stage Collab Dialog**: Redesigned `CollabPinDialog` with 3 dedicated modal screens (PIN Input, Connecting with spinner, and Authentication Failed with auto-focus "Try Again").
* **Spreadsheet DOM Virtualization (`useVirtualRows`)**: Zero-dependency windowing hook rendering 5,000+ keys with sub-500 active DOM elements at 60fps.
* **Bounded AI Translation Batching**: Added `chunkArray` (size 25) and bounded concurrency in OpenRouter translation engine to eliminate token limit overflows.

#### Fixed
* **False-Alarm PIN Error**: Resolved stale error persistence when opening collaboration links without keys.
* **Premature Workspace Activation**: Gated guest workspace activation until remote translation items or peers are verified, preventing empty grid states on join.
* **Host Session Protection**: Host nodes now emit `{ type: 'auth-rejected' }` signaling messages instead of dropping sessions when receiving undecryptable guest packets.
* **Modal Focus Ring Elimination**: Removed Chromium default white focus ring on dialog containers via `outline-none focus:outline-none ring-0`.
* **Fail-Closed Security**: Prevented unencrypted plaintext GitHub token storage when encryption fails.
* **Accessibility Remediation**: Resolved 100+ a11y lint warnings across table divider handles, keyboard handlers, and modal form attributes.

#### Changed
* Test suite expanded to 60 test files and 456 passing tests (100% Vitest pass rate).
* Complete zero-warning codebase compliance across 155 files with 128 oxlint rules.

</details>

<details>
<summary><strong><img src=".github/assets/icons/box.svg" width="18" height="18" align="absmiddle" /> [1.0.0] - 2026-09-01 — Initial Public Release</strong> (Click to expand)</summary>

* Initial public release of JSON Link.
* Zero-backend spreadsheet studio with edge-to-edge grid and keyboard navigation.
* Two-way disk synchronization via File System Access API with instant Vite HMR.
* AST Tokenizer with ICU MessageFormat, Mustache, and Printf variable protection.
* Rabbit Zawgyi ⇄ Unicode transcoding engine.
* Model Context Protocol (MCP) server for Cursor, Claude Desktop, and Antigravity.
* Multi-platform export (Web JSON, Flutter ARB, iOS Strings, Android XML, TypeScript, Excel, CSV, YAML).
* Client-side zero-knowledge encrypted URL fragment sharing (`#share=...`).

</details>

---

## <img src=".github/assets/icons/check.svg" width="22" height="22" align="absmiddle" /> Community & Contributing

We welcome community contributions, bug reports, format suggestions, and translation improvements!

- **[Contributing Guidelines](CONTRIBUTING.md)**: Development setup, code conventions, testing requirements, and PR lifecycle.
- **[Code of Conduct](CODE_OF_CONDUCT.md)**: Contributor Covenant v2.1 standards for an inclusive, welcoming community.
- **[Issue Templates](.github/ISSUE_TEMPLATE/)**: Structured forms for [Bug Reports](.github/ISSUE_TEMPLATE/bug_report.yml) and [Feature Requests](.github/ISSUE_TEMPLATE/feature_request.yml).
- **[Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md)**: Standard verification checklist for all pull requests.

---

## <img src=".github/assets/icons/shield.svg" width="22" height="22" align="absmiddle" /> Security Policy

JSON Link adheres to strict client-side data sovereignty with zero remote storage. To report security vulnerabilities privately, please review our **[Security Policy](SECURITY.md)** or contact **[contact@pyaephyomaung.dev](mailto:contact@pyaephyomaung.dev)**.

RFC 9116 Vulnerability Disclosure metadata is published at `https://json-link.pages.dev/.well-known/security.txt`.

---

## <img src="public/buy-me-a-coffee-icon.svg" width="22" height="22" align="absmiddle" /> Support the Project

JSON Link is free and open-source, built entirely in my spare time as a passion project for developers and localization teams worldwide. If this tool has saved you hours of copy-pasting spreadsheets, cloud SaaS fees, or debugging broken interpolation tokens, consider supporting the project:

<p align="center">
  <a href="https://github.com/sponsors/pyaephyomaungdev" target="_blank" rel="noopener noreferrer">
    <img src="https://img.shields.io/badge/Sponsor_on_GitHub-ea4aaa?style=for-the-badge&logo=github-sponsors&logoColor=white" alt="GitHub Sponsors" />
  </a>
  &nbsp;&nbsp;
  <a href="https://www.buymeacoffee.com/pyaephyomaa" target="_blank" rel="noopener noreferrer">
    <img src="https://img.shields.io/badge/Buy_Me_A_Coffee-Support_JSON_Link-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black&labelColor=black" alt="Buy Me A Coffee" />
  </a>
</p>

Every sponsor and cup of coffee fuels late-night Zawgyi converter fixes, new exporter formats, and zero-backend features that never lock you into a vendor. 🙏

---

## <img src=".github/assets/icons/file-text.svg" width="22" height="22" align="absmiddle" /> License

MIT © [Pyae Phyo Maung](https://pyaephyomaung.dev) — Free and open-source for developers and teams worldwide.

