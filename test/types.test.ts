import { describe, expectTypeOf, it } from "vitest";

import {
  decode,
  decodeRgb,
  decodeRgba,
  encode,
  type BmpBinaryInput,
  type BmpEncodeInput,
  type BmpImageData,
  type DecodeColorOptions,
  type DecodeOptions,
  type DecodedBmp,
  type DecodedRgb,
  type EncodeOptions,
  type EncodedBmp,
} from "../src/index";

describe("type contracts", () => {
  it("exposes stable encode/decode signatures", () => {
    expectTypeOf(encode).toMatchTypeOf<
      (imgData: BmpImageData, qualityOrOptions?: number | EncodeOptions) => EncodedBmp
    >();
    // What a canvas returns as `ImageData`.
    expectTypeOf<{
      data: Uint8ClampedArray;
      width: number;
      height: number;
    }>().toExtend<BmpEncodeInput>();
    expectTypeOf(decode).toMatchTypeOf<
      (bmpData: BmpBinaryInput, options?: DecodeOptions) => DecodedBmp
    >();
    expectTypeOf(decodeRgba).toMatchTypeOf<
      (bmpData: BmpBinaryInput, options?: DecodeColorOptions) => DecodedBmp
    >();
    expectTypeOf(decodeRgb).toMatchTypeOf<
      (bmpData: BmpBinaryInput, options?: DecodeColorOptions) => DecodedRgb
    >();
  });
});
