# Contributing to JSON Link

Thank you for your interest in contributing to **JSON Link**! We welcome bug fixes, performance improvements, format parsers, and localization features that uphold our core philosophy: **zero-latency client-side processing, strict data sovereignty, and robust type safety**.

---

## Code of Conduct

All contributors are expected to adhere to our [Code of Conduct](CODE_OF_CONDUCT.md) in all project interactions.

---

## Getting Started

### Prerequisites

- **Node.js**: `v22.22.2` or later (`nvm use` picks it up from `.nvmrc`).
- **Package Manager**: `npm` (v10+).

### Development Setup

1. **Fork and clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/json-link.git
   cd json-link
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the local Vite development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Project Architecture & Directory Layout

- `src/` — React 19 single-page application and UI components.
  - `src/lib/` — Pure client-side algorithms, format parsers, encryption utilities, and translation engine.
  - `src/components/` — UI modals, tables, and dialogs built with Tailwind CSS v4 and Radix UI.
  - `src/types/` — Shared TypeScript type definitions.
- `packages/` — Monorepo ecosystem tools:
  - `packages/vite-plugin/` — `@jsonlink/vite-plugin` for two-way disk sync and Vite HMR.
  - `packages/create-jsonlink/` — CLI scaffolding tool.
- `mcp/` — JSON-RPC 2.0 Model Context Protocol server.
- `public/` — Static assets, Web App Manifest, Service Worker, and web compliance files (`_headers`, `security.txt`, `llms.txt`, etc.).

---

## Quality Assurance & Verification Standards

Before submitting a Pull Request, run the same checks as CI:

```bash
npm run verify && npm run build
```

### Shared modules

`@jsonlink/mcp` and `@jsonlink/vite-plugin` have no runtime dependencies, so they carry generated copies of a few files from `src/lib/` (Zawgyi detection, placeholder parsing, Android XML). Edit the file in `src/lib/`, then run:

```bash
npm run sync:shared
```

A test fails when the copies are out of date.

### Releasing the npm packages

1. Bump `version` in `mcp/package.json` or `packages/*/package.json` and merge to `main`.
2. Publish a GitHub release. The **Publish npm packages** workflow publishes every version that is not on npm yet. It needs an `NPM_TOKEN` repository secret.

> [!NOTE]
> All Pull Requests must maintain **0 lint warnings**, **0 TypeScript errors**, and **100% test pass rate**.

---

## Pull Request Guidelines

1. **Branch Naming**:
   - `feat/<feature-name>` for new features.
   - `fix/<bug-description>` for bug fixes.
   - `perf/<optimization>` for performance enhancements.
   - `docs/<topic>` for documentation updates.

2. **Commit Conventions**:
   We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:
   - `feat(...)`: A new feature or parser format.
   - `fix(...)`: A bug fix or security patch.
   - `perf(...)`: Code change that improves performance.
   - `test(...)`: Adding or updating test cases.
   - `docs(...)`: Documentation changes only.

3. **Self-Contained Changes**:
   Keep Pull Requests focused and cohesive. If proposing a substantial architectural shift, open an issue first to discuss the design.

---

## Reporting Issues

- **Bug Reports**: Use our [Bug Report Template](.github/ISSUE_TEMPLATE/bug_report.yml).
- **Feature Proposals**: Use our [Feature Request Template](.github/ISSUE_TEMPLATE/feature_request.yml).
- **Security Vulnerabilities**: Do not file public issues. Follow [SECURITY.md](SECURITY.md).
