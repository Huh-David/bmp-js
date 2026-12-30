// Runs the built package on the oldest supported Node.js versions, which the test tools no longer
// support. Uses nothing but Node.js itself.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

import * as esm from "@huh-david/bmp-js";
import * as esmSharp from "@huh-david/bmp-js/sharp";

const require = createRequire(import.meta.url);
const builds = [
  { ...esm, ...esmSharp },
  { ...require("@huh-david/bmp-js"), ...require("@huh-david/bmp-js/sharp") },
];
const fixtures = new URL("../fixtures/", import.meta.url);
const files = readdirSync(fixtures).filter((name) => name.endsWith(".bmp"));
assert.ok(files.length > 20, "fixtures are missing");

for (const { decode, decodeRgb, decodeRgba, encode, encodeFromSharp, sharpFromBmp } of builds) {
  for (const name of files) {
    const image = decode(readFileSync(new URL(name, fixtures)));
    const copy = decode(encode(image, { bitPP: 32 }).data);
    assert.deepEqual(copy.data, image.data, name);
  }

  const pixels = { data: Uint8Array.of(10, 20, 30, 255, 200, 100, 50, 255), width: 2, height: 1 };
  for (const bitPP of [4, 8, 24, 32]) {
    const file = encode(pixels, { bitPP, fromRGBA: true }).data;
    assert.deepEqual(decodeRgba(file).data, pixels.data);
    assert.deepEqual([...decodeRgb(file).data], [10, 20, 30, 200, 100, 50]);
  }

  const file = encodeFromSharp({ ...pixels, channels: 4 });
  const fakeSharp = (data, options) => ({ data, ...options });
  assert.deepEqual(sharpFromBmp(file, fakeSharp).data, pixels.data);
  assert.throws(() => decode(file, { maxPixels: 1 }), /too large/);
}

console.log(`Node.js ${process.version}: ${files.length} fixtures, ESM and CommonJS`);
