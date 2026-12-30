import { decode } from "./decoder";
import { encode } from "./encoder";
import { decodeRgb, decodeRgba } from "./output-format";

export type {
  BmpBinaryInput,
  BmpImageData,
  BmpPaletteColor,
  DecodeColorOptions,
  DecodeOptions,
  DecodedBmp,
  DecodedRgb,
  EncodeBitDepth,
  EncodeOptions,
  EncodedBmp,
} from "./types";
export { BmpDecoder } from "./decoder";
export { BmpEncoder } from "./encoder";
export { decode, encode, decodeRgba, decodeRgb };

/** @internal Kept for `import bmp from`; the generated API docs list the named exports only. */
const bmp = {
  encode,
  decode,
  decodeRgba,
  decodeRgb,
};

export default bmp;
