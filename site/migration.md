# Move from bmp-js

`decode` and `encode` work as in `bmp-js` and `bmp-ts`, with the same pixel order. For most projects the new import is the whole change.

```bash
npm uninstall bmp-js bmp-ts
npm install @huh-david/bmp-js
```

```ts
import bmp from "bmp-js"; // [!code --]
import bmp from "@huh-david/bmp-js"; // [!code ++]

const image = bmp.decode(bytes);
```

With CommonJS, `require("@huh-david/bmp-js")` has `decode` and `encode` as before.

## What is different

- **Node.js:** 22, 24 or 26. Older versions back to 16 also run it, without official support.
- **Alpha:** files without transparency get an alpha of 255. `bmp-js` returns 0, which makes the picture invisible wherever alpha counts. Remove code that corrects this.
- **Result type:** `data` is a `Uint8Array`, not a `Buffer`. Where you need a `Buffer`, use `Buffer.from(data.buffer, data.byteOffset, data.byteLength)`.
- **Colors:** files with a V5 header, RGB565 pixels or RLE compression come out right.
- **Damaged files:** they throw an `Error`. So do images above 100 million pixels, unless you [raise the limit](/decode#files-from-strangers).

If you converted ABGR to RGBA by hand, `decodeRgba` replaces that loop. For the other direction there is `encode(image, { fromRGBA: true })`.

## Let an AI agent do it

There is a [prompt for coding agents](https://github.com/Huh-David/bmp-js/blob/master/docs/ai-migration-prompt.md) that covers imports, pixel order and tests.
