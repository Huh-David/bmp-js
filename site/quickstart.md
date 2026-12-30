# Quickstart

Use Node.js 22, 24 or 26. Older versions back to 16 [work too](/compatibility), but no longer get security updates.

::: code-group

```bash [npm]
npm install @huh-david/bmp-js
```

```bash [pnpm]
pnpm add @huh-david/bmp-js
```

```bash [yarn]
yarn add @huh-david/bmp-js
```

:::

## Read a file

```ts
import { decodeRgba } from "@huh-david/bmp-js";
import { readFile } from "node:fs/promises";

const image = decodeRgba(await readFile("photo.bmp"));

console.log(image.width, image.height);
console.log(image.data.subarray(0, 4)); // first pixel: red, green, blue, alpha
```

`data` holds four bytes per pixel and starts at the top left, whatever the bit depth of the file. More in [Decode](/decode).

## Write a file

```ts
import { decode, encode } from "@huh-david/bmp-js";
import { readFile, writeFile } from "node:fs/promises";

const image = decode(await readFile("photo.bmp"));
const file = encode(image);

await writeFile("copy.bmp", file.data);
```

This example uses `decode` instead of `decodeRgba`, because `encode` expects the bytes in the order alpha, blue, green, red. If your pixels are in RGBA order, call `encode(image, { fromRGBA: true })`. More in [Encode](/encode).

## CommonJS

```js
const { decodeRgba } = require("@huh-david/bmp-js");
```
