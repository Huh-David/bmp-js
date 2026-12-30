import { describe, expect, it } from "vitest";

import { encode, type EncodeBitDepth } from "../src/index";
import { PALETTE } from "./helpers";

const ABGR = new Uint8Array(
  [[40, 3, 2, 1].map((v) => v * 6), [255, 0, 0, 255], [9, 200, 90, 20]].flat(),
);
const RGBA = new Uint8Array(
  [[1, 2, 3, 40].map((v) => v * 6), [255, 0, 0, 255], [20, 90, 200, 9]].flat(),
);
const SIZE = { width: 3, height: 1 };

describe("encode with fromRGBA", () => {
  it.each<EncodeBitDepth>([1, 4, 8, 16, 24, 32])(
    "writes the same %s-bit file as from ABGR",
    (bitPP) => {
      const options = bitPP === 4 || bitPP === 8 ? { bitPP, palette: PALETTE } : { bitPP };

      expect(encode({ ...SIZE, data: RGBA }, { ...options, fromRGBA: true }).data).toEqual(
        encode({ ...SIZE, data: ABGR }, options).data,
      );
    },
  );

  it("takes the clamped array of a canvas and leaves its pixels alone", () => {
    const data = Uint8ClampedArray.from(RGBA);

    expect(encode({ ...SIZE, data }, { fromRGBA: true }).data).toEqual(
      encode({ ...SIZE, data: ABGR }).data,
    );
    expect(Array.from(data)).toEqual(Array.from(RGBA));
  });

  it("starts at the offset of a view", () => {
    const data = new Uint8Array([7, 7, 7, ...RGBA]).subarray(3);

    expect(encode({ ...SIZE, data }, { fromRGBA: true }).data).toEqual(
      encode({ ...SIZE, data: ABGR }).data,
    );
  });

  it("names the expected order when pixels are missing", () => {
    const image = { ...SIZE, data: RGBA.subarray(0, 11) };

    expect(() => encode(image, { fromRGBA: true })).toThrow("at least 12 bytes for 3x1 RGBA data");
    expect(() => encode(image)).toThrow("at least 12 bytes for 3x1 ABGR data");
  });
});
