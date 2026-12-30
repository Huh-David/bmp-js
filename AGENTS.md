# AGENTS.md

This file defines repository-specific guidance for coding agents and contributors.

## Project Overview

- Package: `@huh-david/bmp-js`
- Runtime: the maintained Node.js LTS versions (22, 24, 26) are supported and needed for development. `engines` allows `>=16` so that packages like tesseract.js can depend on this one; `pnpm test:old-node` checks that the build runs there
- Language: TypeScript
- Module outputs: dual ESM + CommonJS (via `tsdown`)
- Public API: `encode` and `decode`
- Pixel layout in decoded buffers: `ABGR`

## Setup

1. Install dependencies:
   - `pnpm install`
2. Run the full quality gate before finalizing:
   - `pnpm check`

## Source Layout

- `src/` library source
- `fixtures/` BMP fixtures used by tests
- `test/` Vitest suite
- `site/` documentation, written for newcomers: a working example comes before the explanation. `pnpm docs:stamps` redraws the BMP files on its start page, and the benchmark page includes `bench/README.md`
- `bench/` comparison with similar packages (`pnpm bench`), with its own dependencies
- `.changeset/` release metadata
- `.github/workflows/` CI and release automation

## Required Quality Gate

- `pnpm check` must pass; CI and the release workflow run the same command.
- `test/consumer` is compiled against `dist` as an ESM and a CommonJS project (`pnpm types:check`).

## API and Compatibility Rules

- Keep `encode`/`decode` behavior backward-compatible unless explicitly requested.
- Do not silently change decoded channel order (`ABGR`).
- Preserve dual module compatibility:
  - ESM import path from `dist/index.js`
  - CommonJS require path from `dist/index.cjs`
- Keep exported TypeScript types stable unless the change is intentional and documented.

## Testing Rules

- Add or update tests for any behavior change.
- Write codec tests with hand-made bytes and exact expected pixels (`test/helpers.ts`). A roundtrip
  alone hides mistakes that encoder and decoder share.
- Keep fixture-based coverage for bit depths and RLE cases.
- Keep fixture provenance metadata updated in `docs/fixture-provenance.json`.
- If decoding/encoding behavior changes intentionally, update snapshots in:
  - `test/__snapshots__/roundtrip.test.ts.snap`

## Release Rules

- Use Changesets for user-visible changes:
  - `pnpm changeset`
- Do not manually edit version/changelog files as a substitute for changesets.
- CI and release workflows must remain green and functional.

## Editing Guidance

- Prefer focused, minimal diffs.
- Avoid unnecessary dependency churn.
- Do not reintroduce legacy JS entrypoints (`index.js`, `lib/*`).
- Keep docs in sync when scripts, API, or release flow changes.
