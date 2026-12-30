# Decode

All three functions take the bytes of a BMP file: a `Buffer`, an `ArrayBuffer` or any typed array.

## Pixel order

| Function     | Bytes per pixel         | Use it for                              |
| ------------ | ----------------------- | --------------------------------------- |
| `decodeRgba` | red, green, blue, alpha | canvas, sharp and most image libraries  |
| `decodeRgb`  | red, green, blue        | libraries that take three channels      |
| `decode`     | alpha, blue, green, red | `encode`, and code written for `bmp-js` |

If red and blue look swapped, or the picture is tinted, the code that reads the pixels most likely expects RGBA. Use `decodeRgba`.

## Read one pixel

```ts
const image = decodeRgba(bytes);

const x = 10;
const y = 20;
const start = (y * image.width + x) * 4;
const [red, green, blue, alpha] = image.data.subarray(start, start + 4);
```

Files without transparency get an alpha of 255.

## Draw it on a canvas

```ts
const response = await fetch("/photo.bmp");
const image = decodeRgba(await response.arrayBuffer());

canvas.width = image.width;
canvas.height = image.height;
canvas
  .getContext("2d")
  .putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
```

## Files from strangers

A file can claim to be far larger than it is. `decode` throws an `Error` for damaged files, and also for images with more than 100 million pixels, before it reserves memory for them. Set your own limit with `maxPixels`:

```ts
try {
  const image = decodeRgba(upload, { maxPixels: 20_000_000 });
} catch (error) {
  // not a BMP, damaged, not supported or too large
}
```

`maxPixels: Infinity` turns the limit off.

## 16-bit files with alpha

Some programs use the top bit of a 16-bit pixel for transparency, but the file does not say so. Pass `treat16BitAs15BitAlpha: true` if you know that yours does.

```ts
const sprite = decodeRgba(bytes, { treat16BitAs15BitAlpha: true });
```

The [API page](/api) lists every field of the result.
