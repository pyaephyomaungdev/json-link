# AGENTS.md — JSON Link Repository Guide

## Package Layout
- **Root (`src/`)**: React 19 + TypeScript + Vite 6 + Tailwind v4 localization studio deployed to Cloudflare Pages (`dist/`).
- **`mcp/` (`@jsonlink/mcp`)**: Zero-dependency stdio JSON-RPC 2.0 MCP server (`tsc -p mcp/tsconfig.json`).
- **`packages/vite-plugin/` (`@jsonlink/vite-plugin`)**: Vite dev-mode middleware (`/__jsonlink`) + `jsonlink lint` CLI (`tsc -p packages/vite-plugin/tsconfig.json`). Built client assets in `packages/vite-plugin/client/` are generated (gitignored) and populated via `npm run plugin:copy-client`.
- **`packages/create-jsonlink/` (`create-jsonlink`)**: Interactive React + Vite + i18n starter scaffolder (`tsc -p packages/create-jsonlink/tsconfig.json`).
- **`workers/` & `functions/`**: Cloudflare Durable Object WebRTC signaling relay and Pages middleware.

## Verification Gate
Run the full local verification suite before committing or opening a PR:
```bash
npm run verify && npm run build
```
`npm run verify` runs `oxlint`, `tsc -b --noEmit`, `mcp:build`, `packages/vite-plugin` typecheck, `create:build`, and all Vitest suites (`vitest run`).

## Key Invariants
- **Self-hosted fonts & zero-telemetry CSP**: Never introduce Google Fonts `<link>` tags or external font CDNs in `index.html`, `src/`, or `packages/vite-plugin/src/dashboardHtml.ts`. `scripts/seo.test.mjs` and `public/_headers` enforce `font-src 'self'` and `script-src 'self'`.
- **Prototype-pollution & path-containment safety**: Any `unflattenObject` implementation must guard `__proto__`, `constructor`, and `prototype`; any disk read/write endpoint (`vite-plugin`, `mcp`) must enforce directory containment and `isValidLanguageCode`.
- **Shared modules**: `myanmarFont.ts`, `placeholders.ts` and `androidXml.ts` live in `src/lib/`; the copies in `mcp/src` and `packages/vite-plugin/src` are generated. Edit the original and run `npm run sync:shared`.
- **User files on disk**: `writeLocalesToDisk` must never overwrite a locale file it could not parse, delete a language the user did not remove, or change the type or structure of unedited values.
- **Release checklist**: When bumping versions, update `package.json`, `package-lock.json`, `CHANGELOG.md`, `AboutPage.tsx`, `DocsPage.tsx`, `ChangelogPage.tsx`, `README.md`, and the corresponding version tests.
