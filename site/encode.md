# Encode

`encode` turns pixels into a complete BMP file. Without options it writes 24 bits per pixel.

```ts
import { encode } from "@huh-david/bmp-js";
import { writeFile } from "node:fs/promises";

const width = 2;
const height = 1;
const data = Uint8Array.of(
  ...[255, 0, 0, 255], // alpha, blue, green, red: a red pixel
  ...[255, 255, 0, 0], // a blue pixel
);

const file = encode({ data, width, height });
await writeFile("two-pixels.bmp", file.data);
```

## From RGBA pixels

`encode` reads each pixel as alpha, blue, green, red. That is RGBA backwards, so reverse every group of four bytes:

```ts
const abgr = new Uint8Array(rgba.length);
for (let i = 0; i < rgba.length; i += 1) {
  abgr[i] = rgba[i ^ 3]; // 0, 1, 2, 3 reads 3, 2, 1, 0
}

const file = encode({ data: abgr, width, height });
```

If the pixels come from sharp, [`encodeFromSharp`](/sharp#write-a-bmp) does this for you.

## Bits per pixel

```ts
const file = encode(image, { bitPP: 32 });
```

| `bitPP` | Colors                   | Palette                   |
| ------- | ------------------------ | ------------------------- |
| 1       | 2                        | optional, white and black |
| 4       | up to 16                 | required                  |
| 8       | up to 256                | required                  |
| 16      | 32,768                   | no                        |
| 24      | 16.7 million             | no                        |
| 32      | 16.7 million, with alpha | no                        |

## Use a palette

Each pixel takes the closest color of the palette. This writes a grayscale file with 8 bits per pixel:

```ts
const palette = Array.from({ length: 256 }, (_, value) => ({
  red: value,
  green: value,
  blue: value,
  quad: 0,
}));

const file = encode(image, { bitPP: 8, palette });
```

A gray palette does not weigh the colors the way the eye does. Convert the picture to gray first if brightness matters. The package does not create palettes from a picture.

## Row order

Files are written with the top row first. If an old program shows the picture upside down or refuses it, write the bottom row first:

```ts
const file = encode(image, { orientation: "bottom-up" });
```
