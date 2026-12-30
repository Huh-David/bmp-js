# Use with sharp

[sharp](https://sharp.pixelplumbing.com) converts and resizes images, but the version from npm cannot read or write BMP. The adapter closes that gap.

```bash
npm install @huh-david/bmp-js sharp
```

## BMP to PNG, JPEG or WebP

```ts
import { sharpFromBmp } from "@huh-david/bmp-js/sharp";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const image = sharpFromBmp(await readFile("photo.bmp"), sharp);

await image.resize(800).png().toFile("photo.png");
```

`sharpFromBmp` returns a normal sharp image, so everything sharp can do works from there.

## Accept BMP next to other formats

```ts
import { isBmp, sharpFromBmp } from "@huh-david/bmp-js/sharp";

const image = isBmp(upload) ? sharpFromBmp(upload, sharp) : sharp(upload);
```

For uploads you can lower the size limit: `sharpFromBmp({ input: upload, sharp, maxPixels: 20_000_000 })`.

## Write a BMP

```ts
import { encodeFromSharp } from "@huh-david/bmp-js/sharp";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const raw = await sharp("photo.png").raw().toBuffer({ resolveWithObject: true });

await writeFile("photo.bmp", encodeFromSharp(raw));
```

Images with three channels become 24-bit files, images with four channels 32-bit files. `encodeFromSharp(raw, { bitDepth: 8 })` writes a smaller file with 256 colors picked from the image.

## All functions

| Function                                    | Result                                                        |
| ------------------------------------------- | ------------------------------------------------------------- |
| `isBmp(input)`                              | `true` if the bytes start like a BMP file                     |
| `sharpFromBmp(input, sharp?)`               | a sharp image; loads the installed sharp if you pass none     |
| `sharpFromBmp({ input, sharp, maxPixels })` | the same with a size limit                                    |
| `decodeForSharp(input, { maxPixels }?)`     | `{ data, raw }` for `sharp(data, { raw })`                    |
| `encodeFromSharp({ data, info }, options?)` | the BMP file; options are `bitDepth`, `topDown` and `palette` |

`encodeFromSharp` also takes `(data, info, options?)` and `({ data, width, height, channels }, options?)`. `toSharpInput` is the old name of `decodeForSharp`.
