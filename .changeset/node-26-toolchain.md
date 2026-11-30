---
"@huh-david/bmp-js": patch
---

Verify Node.js 26 (LTS) support in CI and refresh the build toolchain (tsup 9, Vitest 5.1, latest lint/format tooling). Add regression tests confirming that BITMAPV4/V5 palettes and 16-bit `BI_BITFIELDS` images decode correctly (reported upstream as shaozilee/bmp-js#39 and #19).
