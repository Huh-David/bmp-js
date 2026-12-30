import { describe, expect, it } from "vitest";

import { decode, type DecodeOptions } from "../src/index";
import { buildBmp, type BmpParts } from "./helpers";

const word = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff];
const dword = (value: number): number[] => [...word(value), ...word(value >>> 16)];

/** Decodes a single row and returns one ABGR array per pixel. */
function pixels(parts: Omit<BmpParts, "width" | "height">, width: number, options?: DecodeOptions) {
  const { data } = decode(buildBmp({ ...parts, width, height: 1 }), options);
  return Array.from({ length: width }, (_, x) => Array.from(data.subarray(x * 4, x * 4 + 4)));
}

describe("direct color pixels", () => {
  it("reads 16-bit pixels as opaque RGB555 without masks", () => {
    const row = [0x7c00, 0x03e0, 0x001f, 0x8000].flatMap(word);

    expect(pixels({ bitPP: 16, pixels: row }, 4)).toEqual([
      [255, 0, 0, 0xf8],
      [255, 0, 0xf8, 0],
      [255, 0xf8, 0, 0],
      [255, 0, 0, 0],
    ]);
  });

  it("uses the top bit as alpha and the full 0..255 range with treat16BitAs15BitAlpha", () => {
    const row = [0xfc00, 0x03e0, 0x801f, 0x0210].flatMap(word);
    const options = { treat16BitAs15BitAlpha: true };

    expect(pixels({ bitPP: 16, pixels: row }, 4, options)).toEqual([
      [255, 0, 0, 255],
      [0, 0, 255, 0],
      [255, 255, 0, 0],
      [0, 131, 131, 0],
    ]);
  });

  it("applies treat16BitAs15BitAlpha only to files with the RGB555 layout", () => {
    const options = { treat16BitAs15BitAlpha: true };
    const rgb555 = { bitPP: 16, compress: 3, masks: [0x7c00, 0x03e0, 0x001f] };
    const rgb565 = { bitPP: 16, compress: 3, masks: [0xf800, 0x07e0, 0x001f] };

    expect(pixels({ ...rgb555, pixels: [...word(0x7c00), 0, 0] }, 1, options)).toEqual([
      [0, 0, 0, 255],
    ]);
    expect(pixels({ ...rgb565, pixels: [...word(0xf800), 0, 0] }, 1, options)).toEqual([
      [255, 0, 0, 0xf8],
    ]);
  });

  it("applies RGB565 masks", () => {
    const row = [0xf800, 0x07e0, 0x001f, 0].flatMap(word);
    const masks = [0xf800, 0x07e0, 0x001f];

    expect(pixels({ bitPP: 16, compress: 3, masks, pixels: row }, 3)).toEqual([
      [255, 0, 0, 0xf8],
      [255, 0, 0xfc, 0],
      [255, 0xf8, 0, 0],
    ]);
  });

  it("reads the fourth mask as alpha with BI_ALPHABITFIELDS", () => {
    const row = [0xf123, 0x0fff].flatMap(word);
    const masks = [0x0f00, 0x00f0, 0x000f, 0xf000];

    expect(pixels({ bitPP: 16, compress: 6, masks, pixels: row }, 2)).toEqual([
      [0xf0, 0x30, 0x20, 0x10],
      [0, 0xf0, 0xf0, 0xf0],
    ]);
  });

  it("keeps the top eight bits of 10-bit channels", () => {
    const row = dword(0x3ff00000 | (0x155 << 10) | 0x004);
    const masks = [0x3ff00000, 0x000ffc00, 0x000003ff];

    expect(pixels({ bitPP: 32, compress: 3, masks, pixels: row }, 1)).toEqual([
      [255, 1, 0x55, 255],
    ]);
  });

  it("applies masks that move 32-bit channels, including one in the top byte", () => {
    const masks = [0xff000000, 0x00ff0000, 0x0000ff00, 0x000000ff];

    expect(pixels({ bitPP: 32, compress: 6, masks, pixels: dword(0x81624324) }, 1)).toEqual([
      [0x24, 0x43, 0x62, 0x81],
    ]);
  });

  // The search for the end of the mask must stop at bit 32.
  it("reads a mask that covers all 32 bits", () => {
    const masks = [0xffffffff, 0x0000ff00, 0x000000ff];

    expect(pixels({ bitPP: 32, compress: 3, masks, pixels: dword(0x81624324) }, 1)).toEqual([
      [255, 0x24, 0x43, 0x81],
    ]);
  });

  it("falls back to BGRA channel positions for empty 32-bit masks", () => {
    const row = dword(0x11223344);

    expect(pixels({ bitPP: 32, compress: 3, masks: [0, 0, 0], pixels: row }, 1)).toEqual([
      [255, 0x44, 0x33, 0x22],
    ]);
  });

  it("takes alpha from the fourth byte of plain 32-bit pixels", () => {
    expect(pixels({ bitPP: 32, pixels: [1, 2, 3, 4] }, 1)).toEqual([[4, 1, 2, 3]]);
  });

  it("skips the row padding of 24-bit rows", () => {
    const bmp = buildBmp({
      width: 1,
      height: 2,
      bitPP: 24,
      pixels: [1, 2, 3, 99, 4, 5, 6, 99],
    });

    expect(Array.from(decode(bmp).data)).toEqual([255, 4, 5, 6, 255, 1, 2, 3]);
  });
});
