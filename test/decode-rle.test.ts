import { describe, expect, it } from "vitest";

import { decode } from "../src/index";
import { buildBmp, draw, PALETTE } from "./helpers";

const EOL = [0, 0];
const END = [0, 1];

function drawRle(bitPP: 4 | 8, width: number, height: number, pixels: number[]): string[] {
  const compress = bitPP === 8 ? 1 : 2;
  return draw(decode(buildBmp({ width, height, bitPP, compress, palette: PALETTE, pixels })));
}

// "." marks pixels the stream never writes.
describe("RLE8", () => {
  it("decodes runs, bottom row first", () => {
    expect(drawRle(8, 4, 2, [3, 1, 1, 2, ...EOL, 4, 3, ...END])).toEqual(["BBBB", "RRRG"]);
  });

  it("skips the pad byte after an odd literal block", () => {
    expect(drawRle(8, 5, 1, [0, 3, 1, 2, 3, 0, 2, 4, ...END])).toEqual(["RGBYY"]);
    expect(drawRle(8, 6, 1, [0, 4, 1, 2, 3, 4, 2, 0, ...END])).toEqual(["RGBYKK"]);
  });

  it("returns to the first column at the end of a line", () => {
    expect(drawRle(8, 4, 2, [1, 1, ...EOL, 2, 2, ...END])).toEqual(["GG..", "R..."]);
  });

  it("moves right and up on a delta in a bottom-up image", () => {
    expect(drawRle(8, 4, 3, [1, 1, 0, 2, 1, 2, 1, 2, ...END])).toEqual(["..G.", "....", "R..."]);
  });

  it("moves right and down on a delta in a top-down image", () => {
    expect(drawRle(8, 4, -3, [1, 1, 0, 2, 1, 2, 1, 2, ...END])).toEqual(["R...", "....", "..G."]);
  });

  it("clips runs and literals at the right edge and above the image", () => {
    expect(drawRle(8, 3, 1, [9, 1, ...END])).toEqual(["RRR"]);
    expect(drawRle(8, 3, 1, [2, 1, 0, 4, 2, 3, 4, 0, ...END])).toEqual(["RRG"]);
    expect(drawRle(8, 3, 1, [3, 1, ...EOL, 3, 2, ...END])).toEqual(["RRR"]);
    // A long run must not spill into the next row.
    expect(drawRle(8, 3, -2, [5, 1, ...END])).toEqual(["RRR", "..."]);
    expect(drawRle(8, 3, -2, [2, 1, 3, 2, ...END])).toEqual(["RRG", "..."]);
    expect(drawRle(8, 3, -2, [4, 1, 2, 2, ...END])).toEqual(["RRR", "..."]);
  });

  it("stops at the end marker and accepts a missing one", () => {
    expect(drawRle(8, 3, 1, [1, 1, ...END, 2, 2])).toEqual(["R.."]);
    expect(drawRle(8, 3, 1, [1, 1])).toEqual(["R.."]);
  });

  it("rejects a literal block that ends early", () => {
    expect(() => drawRle(8, 4, 1, [0, 4, 1, 2])).toThrow(/out-of-range/);
  });
});

describe("RLE4", () => {
  it("alternates the two nibbles of a run, starting with the high one", () => {
    expect(drawRle(4, 5, 1, [5, 0x12, ...END])).toEqual(["RGRGR"]);
  });

  it("pads literal blocks to an even number of bytes", () => {
    // Three pixels take two bytes: no padding. Five take three: one pad byte.
    expect(drawRle(4, 4, 1, [0, 3, 0x12, 0x30, 1, 0x44, ...END])).toEqual(["RGBY"]);
    expect(drawRle(4, 6, 1, [0, 5, 0x12, 0x34, 0x10, 0, 1, 0x22, ...END])).toEqual(["RGBYRG"]);
  });

  it("returns to the first column at the end of a line", () => {
    expect(drawRle(4, 4, 2, [1, 0x11, ...EOL, 2, 0x22, ...END])).toEqual(["GG..", "R..."]);
  });

  it("follows the row direction on a delta", () => {
    const stream = [1, 0x11, 0, 2, 1, 2, 1, 0x22, ...END];

    expect(drawRle(4, 4, 3, stream)).toEqual(["..G.", "....", "R..."]);
    expect(drawRle(4, 4, -3, stream)).toEqual(["R...", "....", "..G."]);
  });

  it("clips at the right edge and rejects a literal block that ends early", () => {
    expect(drawRle(4, 3, 1, [9, 0x11, ...END])).toEqual(["RRR"]);
    expect(drawRle(4, 3, 1, [2, 0x11, 0, 4, 0x23, 0x40, ...END])).toEqual(["RRG"]);
    expect(() => drawRle(4, 8, 1, [0, 8, 0x12])).toThrow(/out-of-range/);
  });
});
