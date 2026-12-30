// Compiled by `pnpm types:check` against the built package, the way an ES module project sees it.
import bmp, { decode, encode, type DecodedBmp, type EncodedBmp } from "@huh-david/bmp-js";
import { decodeForSharp, type DecodedSharpInput } from "@huh-david/bmp-js/sharp";

const decoded: DecodedBmp = decode(new Uint8Array());
const encoded: EncodedBmp = encode(decoded, { bitPP: 32 });

export const raw: DecodedSharpInput = decodeForSharp(encoded.data);
export const viaDefault: DecodedBmp = bmp.decode(encoded.data);
