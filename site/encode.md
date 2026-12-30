# Encode

`encode` turns pixels into a complete BMP file. Without options it writes 24 bits per pixel.

```ts
import { encode } from "@huh-david/bmp-js";
import { writeFile } from "node:fs/promises";

const width = 2;
const height = 1;
const data = Uint8Array.of(
  ...[255, 0, 0, 255], // red, green, blue, alpha: a red pixel
  ...[0, 0, 255, 255], // a blue pixel
);

const file = encode({ data, width, height }, { fromRGBA: true });
await writeFile("two-pixels.bmp", file.data);
```

## Pixel order

| Your pixels                               | Call                                |
| ----------------------------------------- | ----------------------------------- |
| red, green, blue, alpha                   | `encode(image, { fromRGBA: true })` |
| alpha, blue, green, red, as from `decode` | `encode(image)`                     |

The second one is the default because `bmp-js` works that way. If red and blue are swapped in the file, `fromRGBA` is missing.

A canvas returns RGBA, so its `ImageData` fits as it is:

```ts
const image = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);

const file = encode(image, { fromRGBA: true });
```

If the pixels come from sharp, use [`encodeFromSharp`](/sharp#write-a-bmp).

## Bits per pixel

```ts
const file = encode(image, { bitPP: 32 });
```

| `bitPP` | Colors                   | Palette                   |
| ------- | ------------------------ | ------------------------- |
| 1       | 2                        | white and black, or yours |
| 4       | up to 16                 | from the image, or yours  |
| 8       | up to 256                | from the image, or yours  |
| 16      | 32,768                   | no                        |
| 24      | 16.7 million             | no                        |
| 32      | 16.7 million, with alpha | no                        |

## Small files with a palette

With 4 or 8 bits per pixel the file holds a list of colors, the palette, and each pixel points to one of them. `encode` picks the colors itself:

```ts
const file = encode(image, { bitPP: 8 });
```

A picture with no more colors than fit, 16 or 256, keeps them all exactly. For a photo, `encode` picks colors that stay close to the original. Smooth areas can show steps, because it does not dither. These files cannot store transparency.

You can also set the colors yourself. Each pixel then takes the closest one:

```ts
const palette = [
  { red: 0, green: 0, blue: 0, quad: 0 },
  { red: 255, green: 255, blue: 255, quad: 0 },
  { red: 200, green: 30, blue: 30, quad: 0 },
];

const file = encode(image, { bitPP: 4, palette });
```

`quad` is a reserved byte. Leave it at 0.

## Row order

Files are written with the top row first. If an old program shows the picture upside down or refuses it, write the bottom row first:

```ts
const file = encode(image, { orientation: "bottom-up" });
```
