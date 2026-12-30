---
title: Read and write BMP files in JavaScript
aside: false
pageClass: album-page
editLink: false
lastUpdated: false
prev: false
next: false
---

<div class="album">
<div class="album-opening">
<div>

# Read and write BMP files in JavaScript

Give it the bytes of a BMP file and get pixels back, or the other way round. Plain TypeScript, no dependencies.

<div class="album-install">

```bash
npm install @huh-david/bmp-js
```

</div>

```ts
import { decodeRgba } from "@huh-david/bmp-js";
import { readFile } from "node:fs/promises";

const image = decodeRgba(await readFile("photo.bmp"));

image.width; // 640
image.data; // red, green, blue, alpha, …
```

[Quickstart](/quickstart) shows how to write a file again.

</div>
<div class="album-mount">
<figure class="stamp"><img src="/stamps/24.bmp" alt="Pixel picture of a sunset over a mountain lake" width="48" height="36"><figcaption>bmp-js <strong>24</strong></figcaption></figure>
</div>
</div>

<div class="album-sheet">
<figure class="stamp"><img src="/stamps/1.bmp" alt="The lake in two colors" width="48" height="36"><figcaption>2 colors <strong>1</strong></figcaption></figure>
<figure class="stamp"><img src="/stamps/4.bmp" alt="The lake in 16 colors" width="48" height="36"><figcaption>16 colors <strong>4</strong></figcaption></figure>
<figure class="stamp"><img src="/stamps/8.bmp" alt="The lake in 256 colors" width="48" height="36"><figcaption>256 colors <strong>8</strong></figcaption></figure>
<figure class="stamp"><img src="/stamps/16.bmp" alt="The lake in 32,768 colors" width="48" height="36"><figcaption>32,768 <strong>16</strong></figcaption></figure>
<figure class="stamp"><img src="/stamps/24.bmp" alt="The lake in 16.7 million colors" width="48" height="36"><figcaption>16.7 million <strong>24</strong></figcaption></figure>
<figure class="stamp"><img src="/stamps/32.bmp" alt="The lake with an alpha channel" width="48" height="36"><figcaption>with alpha <strong>32</strong></figcaption></figure>
</div>

One picture, written by `encode` with 1 to 32 bits per pixel. Your browser shows the BMP files themselves. [Which formats are supported?](/compatibility)

## Where to go next

- You have a BMP and need PNG, JPEG or WebP: [use it with sharp](/sharp).
- Red and blue are swapped: [choose the pixel order](/decode#pixel-order).
- Your project uses `bmp-js` or `bmp-ts`: [move over](/migration).
- You want to know how fast it is: [see the benchmark](/benchmark).

</div>
