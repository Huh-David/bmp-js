import { describe, expect, it } from "vitest";

import { decode } from "../src/index";
import { buildBmp, draw, PALETTE } from "./helpers";

describe("indexed pixels", () => {
  it("reads 1-bit rows from the highest bit down and skips the row padding", () => {
    const bmp = buildBmp({
      width: 10,
      height: 2,
      bitPP: 1,
      palette: PALETTE.slice(0, 2),
      pixels: [0b10110000, 0b01000000, 0, 0, 0b00000001, 0b10000000, 0, 0],
    });

    // Rows are stored bottom-up.
    expect(draw(decode(bmp))).toEqual(["KKKKKKKRRK", "RKRRKKKKKR"]);
  });

  it("reads 4-bit rows high nibble first with an odd width", () => {
    const bmp = buildBmp({
      width: 5,
      height: 2,
      bitPP: 4,
      palette: PALETTE,
      pixels: [0x01, 0x23, 0x40, 0, 0x43, 0x21, 0x00, 0],
    });

    expect(draw(decode(bmp))).toEqual(["YBGRK", "KRGBY"]);
  });

  it("reads 8-bit rows top-down when the height is negative", () => {
    const pixels = [0, 1, 2, 0, 3, 4, 0, 0];
    const parts = { width: 3, bitPP: 8, palette: PALETTE, pixels };

    expect(draw(decode(buildBmp({ ...parts, height: 2 })))).toEqual(["BYK", "KRG"]);
    expect(draw(decode(buildBmp({ ...parts, height: -2 })))).toEqual(["KRG", "BYK"]);
  });

  it("reads every pixel of an 8-bit row that is longer than four", () => {
    const pixels = [1, 2, 3, 4, 0, 4, 0, 0];

    expect(
      draw(decode(buildBmp({ width: 6, height: 1, bitPP: 8, palette: PALETTE, pixels }))),
    ).toEqual(["RGBYKY"]);
  });

  it("paints indices outside the palette white", () => {
    const bmp = buildBmp({
      width: 4,
      height: 1,
      bitPP: 8,
      palette: PALETTE,
      pixels: [1, 5, 255, 4],
    });

    expect(draw(decode(bmp))).toEqual(["R..Y"]);

    const farOutside = buildBmp({
      width: 4,
      height: 1,
      bitPP: 8,
      palette: PALETTE,
      pixels: [200, 200, 200, 200],
    });
    expect(draw(decode(farOutside))).toEqual(["...."]);
  });

  it("reads the three-byte palette entries of an OS/2 core header", () => {
    const palette = Array.from({ length: 16 }, (_, i) => PALETTE[i % PALETTE.length]!);
    const bmp = buildBmp({
      width: 5,
      height: 1,
      bitPP: 4,
      headerSize: 12,
      palette,
      pixels: [0x01, 0x23, 0x40, 0],
    });

    expect(draw(decode(bmp))).toEqual(["KRGBY"]);
  });

  it("rejects a palette that reaches into the pixel data", () => {
    const bmp = buildBmp({ width: 1, height: 1, bitPP: 8, palette: PALETTE, pixels: [0, 0, 0, 0] });
    new DataView(bmp.buffer).setUint32(46, PALETTE.length + 1, true);

    expect(() => decode(bmp)).toThrow("Palette data overlaps or exceeds pixel data offset");
  });
});
