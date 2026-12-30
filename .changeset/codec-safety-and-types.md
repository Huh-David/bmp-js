---
"@huh-david/bmp-js": minor
---

Fix decoding edge cases, CommonJS types and slow palette encoding

- `treat16BitAs15BitAlpha` works on files with RGB555 pixels: it used to throw on every ordinary 16-bit file
- **new limit:** `decode` throws for images above 100 million pixels, before it allocates memory for them. Set `maxPixels` to change the limit, `Infinity` turns it off. `decodeForSharp` and `sharpFromBmp({ input, maxPixels })` take the same option
- reject uncompressed files that claim more pixels than they contain before allocating memory for them
- **stricter:** throw for a compression that does not fit the bit depth, such as an embedded JPEG. Such files used to decode to noise
- decode much faster: about 3 times for RLE, 7 to 9 times for all other files. Encoding 24-bit files is about 5 times as fast
- accept `ArrayBuffer`s from another realm (jsdom, iframes) and `SharedArrayBuffer`s
- give CommonJS projects with `module: node16` CommonJS type declarations instead of a TS1471 error
- encode 1/4/8-bit images much faster: about 20 times for a 4-megapixel image with 256 colors
