---
"@huh-david/bmp-js": minor
---

Write RGBA pixels and 4/8-bit files without preparing them first

- `encode(image, { fromRGBA: true })` takes RGBA pixels, including the `ImageData` of a canvas
- `encode(image, { bitPP: 8 })` and `{ bitPP: 4 }` work without a palette: images with up to 256 or 16 colors keep them exactly, others get the colors that fit best. This used to throw
- `encodeFromSharp(raw, { bitDepth: 8 })` finds its palette the same way
- The package can be installed on Node.js 16, 18 and 20. Supported versions are still 22, 24 and 26; the older ones get no security updates themselves
