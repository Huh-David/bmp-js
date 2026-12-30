# @huh-david/bmp-js

## 0.10.0

### Minor Changes

- c924757: Write RGBA pixels and 4/8-bit files without preparing them first

  - `encode(image, { fromRGBA: true })` takes RGBA pixels, including the `ImageData` of a canvas
  - `encode(image, { bitPP: 8 })` and `{ bitPP: 4 }` work without a palette: images with up to 256 or 16 colors keep them exactly, others get the colors that fit best. This used to throw
  - `encodeFromSharp(raw, { bitDepth: 8 })` finds its palette the same way
  - The package can be installed on Node.js 16, 18 and 20. Supported versions are still 22, 24 and 26; the older ones get no security updates themselves

## 0.9.0

### Minor Changes

- 09ebada: Fix decoding edge cases, CommonJS types and slow palette encoding

  - `treat16BitAs15BitAlpha` works on files with RGB555 pixels: it used to throw on every ordinary 16-bit file
  - **new limit:** `decode` throws for images above 100 million pixels, before it allocates memory for them. Set `maxPixels` to change the limit, `Infinity` turns it off. `decodeForSharp` and `sharpFromBmp({ input, maxPixels })` take the same option
  - reject uncompressed files that claim more pixels than they contain before allocating memory for them
  - **stricter:** throw for a compression that does not fit the bit depth, such as an embedded JPEG. Such files used to decode to noise
  - decode much faster: about 3 times for RLE, 7 to 9 times for all other files. Encoding 24-bit files is about 5 times as fast
  - accept `ArrayBuffer`s from another realm (jsdom, iframes) and `SharedArrayBuffer`s
  - give CommonJS projects with `module: node16` CommonJS type declarations instead of a TS1471 error
  - encode 1/4/8-bit images much faster: about 20 times for a 4-megapixel image with 256 colors

## 0.8.9

### Patch Changes

- 8add2e1: Verify Node.js 26 (LTS) support in CI and refresh the build toolchain (tsup 9, Vitest 5.1, latest lint/format tooling). Add regression tests confirming that BITMAPV4/V5 palettes and 16-bit `BI_BITFIELDS` images decode correctly (reported upstream as shaozilee/bmp-js#39 and #19).

## 0.8.8

### Patch Changes

- 231f697: Update build and test tooling to the latest releases (pnpm 12, Vitest 5, Changesets 3, oxlint/oxfmt, Playwright, sharp 0.35.5) and resolve all reported dependency advisories. No runtime API changes.

## 0.8.7

### Patch Changes

- 1574836: fix: keep Node builtins out of the browser-safe main entry

  `tsup`'s `shims` option injected an eager `fileURLToPath(import.meta.url)` into
  the chunk shared by both entry points, so importing only `decode`/`encode` from
  the main entry pulled `node:url` into browser bundles. Bundlers that polyfill
  `url` without a `fileURLToPath` export — notably Next.js/Turbopack — then threw
  `(0 , fileURLToPath) is not a function` at module evaluation.

  The shim is now disabled and the optional `sharp` peer derives its own
  resolution base lazily, on first use. Peer resolution still keys off the
  module's own location rather than the caller's `cwd` in both ESM and CJS.

## 0.8.6

### Patch Changes

- 7336eca: Fix implicit `sharp` resolution in the ESM build of the `./sharp` subpath export.

  `__filename` does not exist in ES modules, so the ESM build always fell back to a
  `process.cwd()`-derived base when constructing its `createRequire`. Resolution of the
  optional `sharp` peer therefore depended on the consumer's working directory: an ESM
  consumer running from anywhere other than the project root (systemd units with a
  different `WorkingDirectory`, containers with a different `WORKDIR`, monorepo task
  runners) got a `SharpModuleLoadError` even with `sharp` correctly installed. The ESM
  build now derives a real `__filename` from `import.meta.url`, so both build formats
  resolve relative to the module itself; `process.cwd()` remains only as a last-resort
  fallback.

  `SharpModuleLoadError` now also carries the underlying resolution failure on its `cause`
  property, and its message no longer claims `sharp` is simply missing when it is installed
  but unresolvable. The error class name and public shape are unchanged, and
  `sharpFromBmp(input, sharpModule)` / `sharpFromBmp({ input, sharp })` are unaffected.

## 0.8.5

### Patch Changes

- feb5704: Update all development dependencies to their latest versions and fix the
  home page hero action links so they respect the configured base path
  (`/bmp-js/`) on GitHub Pages instead of resolving to the site root.

## 0.8.4

### Patch Changes

- Refresh development dependencies, migrate the project to pnpm 11, and add support for Sharp 0.35 as an optional peer.

## 0.8.3

### Patch Changes

- Refresh development dependencies to their latest available versions.

## 0.8.2

### Patch Changes

- 2eedd58: Improve package discoverability and migration onboarding.

  Changes:

  - add migration guide in docs and README
  - add AI-assisted migration prompt template
  - refresh npm package keywords for better search discoverability

## 0.8.1

### Patch Changes

- fa578d8: Refresh dependencies to current stable versions, including `sharp` and the Vitest toolchain.

  Highlights:

  - upgrade `sharp` to `0.34.x` in dev dependencies
  - broaden `sharp` optional peer support to `^0.33.5 || ^0.34.0`
  - upgrade Vitest and browser testing stack to `4.1.x`
  - upgrade TypeScript to `6.0.x` and align config for TS6 deprecation handling
  - force `esbuild` to a patched version via `pnpm.overrides` to address advisory GHSA-67mh-4wv8-2f99

## 0.8.0

### Minor Changes

- 865d9a1: Add explicit non-breaking output format helpers for RGB/RGBA-friendly consumers while preserving ABGR as the default decode layout.

  New helpers:

  - `decodeRgba(bmpData, options?)` for explicit RGBA output.
  - `decodeRgb(bmpData, options?)` for packed RGB output (`width * height * 3`).

  This release keeps existing `decode` behavior and `toRGBA` option unchanged.

## 0.7.0

### Minor Changes

- 658e197: Improve the optional `@huh-david/bmp-js/sharp` adapter ergonomics with better input typing and non-breaking overloads.

  Changes include:

  - `isBmp` now acts as a type guard over adapter input sources.
  - Added overload-friendly forms for `sharpFromBmp` and `encodeFromSharp`.
  - Added `info` alias on `decodeForSharp` output for sharper API consistency.
  - Expanded docs and tests for the improved adapter surface.

## 0.6.0

### Minor Changes

- 88c34f1: Add an official optional Sharp adapter subexport at `@huh-david/bmp-js/sharp`.

  The adapter adds:

  - `isBmp(input)` signature checks
  - `decodeForSharp(input)` / `toSharpInput(input)` RGBA+raw decoding helpers
  - `sharpFromBmp(input, sharpModule?)` direct Sharp instance creation
  - `encodeFromSharp({ data, info }, options?)` raw Sharp output to BMP encoding

  `sharp` is configured as an optional peer dependency so core package users are not required to install it.

## 0.5.0

### Minor Changes

- 066e25c: Add multi-bit-depth BMP encoding support and expand encoder coverage.
  - encode now supports output bit depths `1`, `4`, `8`, `16`, `24`, and `32`
  - add palette-based encoding for `1/4/8` bit modes (default black/white palette for `1` bit)
  - keep stable default behavior (`24`-bit output when no `bitPP` option is provided)
  - improve validation and error messages for palette size/value constraints
  - add a comprehensive encoder test matrix (`test/encode-bit-depths.test.ts`) with header, padding, roundtrip, and failure-case assertions

## 0.4.1

### Patch Changes

- 4386ce3: Improve bmp-ts compatibility in decode behavior and options.
  - set alpha to `255` for opaque decode paths instead of `0` (palette, 16-bit without alpha mask, 24-bit, and 32-bit bitfield without alpha mask)
  - add `decode(..., { toRGBA: true })` option to return RGBA output
  - add regression tests for opaque alpha defaults and `toRGBA` conversion

## 0.4.0

### Minor Changes

- f94aa29: Harden BMP decoding/encoding with stronger header parsing, safer bounds checks, typed-array binary APIs, generated deterministic fixtures, fixture provenance validation, and stricter CI/release checks.

## 0.3.0

### Minor Changes

- 35967e7: Modernize the package to a TypeScript-first setup with dual ESM/CJS builds, Vitest, OX tooling, and Changesets-driven release automation.
