import { decode } from "./decoder";
import { encode } from "./encoder";
import { decodeRgb, decodeRgba } from "./output-format";

export type {
  BmpBinaryInput,
  BmpEncodeInput,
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

/** Kept for `import bmp from`; new code should use the named exports. */
const bmp = {
  encode,
  decode,
  decodeRgba,
  decodeRgb,
};

export default bmp;
