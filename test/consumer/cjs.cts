// Compiled by `pnpm types:check` against the built package, the way a CommonJS project sees it.
import bmp = require("@huh-david/bmp-js");
import adapter = require("@huh-david/bmp-js/sharp");

const decoded: bmp.DecodedBmp = bmp.decode(new Uint8Array());
const encoded: bmp.EncodedBmp = bmp.encode(decoded, { bitPP: 32 });
const raw: adapter.DecodedSharpInput = adapter.decodeForSharp(encoded.data);

export = raw;
