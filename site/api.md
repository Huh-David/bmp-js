# API

The types below are included from the source at build time.

## Functions

```ts
function decode(bmpData: BmpBinaryInput, options?: DecodeOptions): DecodedBmp;
function decodeRgba(bmpData: BmpBinaryInput, options?: DecodeColorOptions): DecodedBmp;
function decodeRgb(bmpData: BmpBinaryInput, options?: DecodeColorOptions): DecodedRgb;
function encode(imgData: BmpImageData, options?: EncodeOptions): EncodedBmp;
```

| Function     | Result                                                             |
| ------------ | ------------------------------------------------------------------ |
| `decode`     | ABGR pixels and header fields; RGBA with `toRGBA`                  |
| `decodeRgba` | the same with RGBA pixels                                          |
| `decodeRgb`  | packed RGB pixels, three bytes each                                |
| `encode`     | a complete BMP file from ABGR pixels, 24 bits per pixel by default |

All decoders throw an `Error` on malformed files. A default export with the same four functions
exists for `import bmp from "@huh-david/bmp-js"`.

The Sharp adapter has its own page: [Sharp Adapter](/sharp).

## Types

<<< ../src/types.ts
