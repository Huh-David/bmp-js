import { describe, expect, it } from "vitest";

import { encode, type BmpPaletteColor, type EncodeOptions } from "../src/index";
import { PALETTE } from "./helpers";

const BLACK = [255, 0, 0, 0];
const RED = [255, 0, 0, 255];
const GREEN = [255, 0, 255, 0];
const BLUE = [255, 255, 0, 0];
const WHITE = [255, 255, 255, 255];

const gray = (value: number, quad = 0): BmpPaletteColor => ({
  red: value,
  green: value,
  blue: value,
  quad,
});

/** Encodes ABGR rows and returns the bytes behind the pixel offset. */
function pixelBytes(rows: number[][][], options: EncodeOptions): number[] {
  const image = { width: rows[0]!.length, height: rows.length, data: new Uint8Array(rows.flat(2)) };
  const { data } = encode(image, options);
  return Array.from(data.subarray(new DataView(data.buffer).getUint32(10, true)));
}

describe("encoded pixel bytes", () => {
  it("packs 1-bit pixels from the highest bit down, white first by default", () => {
    const row = [BLACK, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, WHITE, BLACK];

    expect(pixelBytes([row], { bitPP: 1 })).toEqual([0b10000000, 0b10000000, 0, 0]);
  });

  it("packs 4-bit pixels high nibble first", () => {
    expect(pixelBytes([[RED, GREEN, BLUE]], { bitPP: 4, palette: PALETTE })).toEqual([
      0x12, 0x30, 0, 0,
    ]);
  });

  it("writes 16-bit pixels as RGB555", () => {
    expect(
      pixelBytes(
        [
          [RED, GREEN],
          [BLUE, WHITE],
        ],
        { bitPP: 16 },
      ),
    ).toEqual([0x00, 0x7c, 0xe0, 0x03, 0x1f, 0x00, 0xff, 0x7f]);
  });

  it("writes 32-bit pixels as BGRA", () => {
    expect(pixelBytes([[[4, 1, 2, 3]]], { bitPP: 32 })).toEqual([1, 2, 3, 4]);
  });

  it("writes the last row first for bottom-up files", () => {
    const rows = [[RED], [BLUE]];

    expect(pixelBytes(rows, { orientation: "top-down" })).toEqual([0, 0, 255, 0, 255, 0, 0, 0]);
    expect(pixelBytes(rows, { orientation: "bottom-up" })).toEqual([255, 0, 0, 0, 0, 0, 255, 0]);
  });

  it("writes palette entries as blue, green, red, quad", () => {
    const palette = [{ red: 1, green: 2, blue: 3, quad: 4 }];
    const { data } = encode(
      { width: 1, height: 1, data: new Uint8Array(4) },
      { bitPP: 8, palette },
    );

    expect(Array.from(data.subarray(54, 58))).toEqual([3, 2, 1, 4]);
  });
});

describe("palette matching", () => {
  it("picks the nearest entry for each channel", () => {
    const row = [
      [255, 20, 10, 200],
      [255, 10, 200, 20],
      [255, 200, 20, 10],
      [255, 5, 180, 220],
    ];

    expect(pixelBytes([row], { bitPP: 8, palette: PALETTE })).toEqual([1, 2, 3, 4]);
  });

  it("picks the first entry on a tie and for duplicates", () => {
    const row = [
      [0, 15, 15, 15],
      [0, 20, 20, 20],
    ];
    const palette = [gray(10), gray(20), gray(20)];

    expect(pixelBytes([row], { bitPP: 8, palette })).toEqual([0, 1, 0, 0]);
  });

  // The encoder caches; this compares it with the plain definition.
  it.each([
    ["one quad for all entries", () => 0],
    ["different quads", (random: () => number) => random() & 0xff],
  ])("agrees with an exhaustive search for random colors and %s", (_name, quad) => {
    let state = 42;
    const random = (): number => {
      state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
      return state >>> 12;
    };
    // Coarse values make ties and duplicate entries common.
    const channel = (): number => (random() & 7) * 36;
    const palette = Array.from({ length: 200 }, () => ({
      red: channel(),
      green: channel(),
      blue: channel(),
      quad: quad(random),
    }));
    const row = Array.from({ length: 4000 }, () => [0, 0, 0, 0].map(() => random() & 0xff));

    const expected = row.map(([a = 0, b = 0, g = 0, r = 0]) => {
      const distances = palette.map(
        (color) =>
          (color.red - r) ** 2 +
          (color.green - g) ** 2 +
          (color.blue - b) ** 2 +
          (color.quad - a) ** 2,
      );
      return distances.indexOf(Math.min(...distances));
    });

    expect(pixelBytes([row], { bitPP: 8, palette })).toEqual(expected);
  });

  it("lets alpha decide between entries of the same color", () => {
    const row = [
      [250, 9, 9, 9],
      [3, 9, 9, 9],
    ];

    expect(pixelBytes([row], { bitPP: 8, palette: [gray(9, 0), gray(9, 255)] })).toEqual([
      1, 0, 0, 0,
    ]);
  });
});

describe("encode arguments", () => {
  it("accepts pixels in a plain array, which JavaScript callers may pass", () => {
    const data = [255, 1, 2, 3];
    const image = { width: 1, height: 1 };

    expect(encode({ ...image, data: JSON.parse(JSON.stringify(data)) }).data).toEqual(
      encode({ ...image, data: Uint8Array.from(data) }).data,
    );
  });

  const image = { width: 1, height: 1, data: new Uint8Array(RED) };

  it("ignores the legacy numeric quality argument", () => {
    expect(encode(image, 50)).toEqual(encode(image));
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects %s as width and height", (size) => {
    expect(() => encode({ ...image, width: size })).toThrow("width must be a positive integer");
    expect(() => encode({ ...image, height: size })).toThrow("height must be a positive integer");
  });

  it("rejects a 1-bit palette with more than two entries", () => {
    expect(() => encode(image, { bitPP: 1, palette: PALETTE })).toThrow(
      "Palette size 5 is invalid for 1-bit BMP. Expected 1..2.",
    );
  });
});
