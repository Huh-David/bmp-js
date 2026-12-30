---
"@huh-david/bmp-js": minor
---

Fix decoding edge cases, CommonJS types and slow palette encoding

- `treat16BitAs15BitAlpha` works on files with RGB555 pixels: it used to throw on every ordinary 16-bit file
- reject uncompressed files that claim more pixels than they contain before allocating memory for them
- decode 1, 4, 8, 24 and 32-bit files about twice as fast
- accept `ArrayBuffer`s from another realm (jsdom, iframes) and `SharedArrayBuffer`s
- give CommonJS projects with `module: node16` CommonJS type declarations instead of a TS1471 error
- encode 1/4/8-bit images much faster: about 20 times for a 4-megapixel image with 256 colors
