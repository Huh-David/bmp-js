import { describe, expect, it } from "vitest";

import { decodeRgb, encode, type EncodeBitDepth } from "../src/index";

type Rgb = [red: number, green: number, blue: number];

/** Writes one row of opaque pixels without a palette and reads it back. */
function roundtrip(colors: Rgb[], bitPP: EncodeBitDepth) {
  const data = Uint8Array.from(colors.flatMap((color) => [...color, 255]));
  const file = encode({ data, width: colors.length, height: 1 }, { bitPP, fromRGBA: true }).data;
  const pixels = decodeRgb(file).data;

  return {
    paletteSize: new DataView(file.buffer).getUint32(46, true),
    colors: colors.map((_, i) => Array.from(pixels.subarray(i * 3, i * 3 + 3))),
  };
}

describe("palette from the image", () => {
  it.each([
    [4, 16],
    [8, 256],
  ] as const)("keeps every color of a %s-bit image with up to %s colors", (bitPP, size) => {
    // Neighbors differ by one step, which any rounding would lose.
    const colors = Array.from({ length: size }, (_, i): Rgb => [100 + (i & 7), 90 + (i >> 3), 7]);

    const result = roundtrip([...colors, ...colors], bitPP);

    expect(result.colors).toEqual([...colors, ...colors]);
    expect(result.paletteSize).toBe(size);
  });

  it("does not spend entries on alpha, which these files cannot store", () => {
    const data = new Uint8Array([10, 20, 30, 0, 10, 20, 30, 128, 10, 20, 30, 255]);
    const file = encode({ data, width: 3, height: 1 }, { bitPP: 4, fromRGBA: true }).data;

    expect(new DataView(file.buffer).getUint32(46, true)).toBe(1);
    expect(Array.from(file.subarray(54, 58))).toEqual([30, 20, 10, 0]);
  });

  it.each([
    [0, 105, 101],
    [0, 106, 102],
    [1, 105, 101],
    [1, 106, 102],
    [2, 105, 101],
    [2, 106, 102],
  ])("merges the closest colors first, on channel %s with %s", (channel, close, merged) => {
    const color = (value: number): Rgb => {
      const rgb: Rgb = [50, 50, 50];
      rgb[channel] = value;
      return rgb;
    };
    // 17 colors for 16 entries: three pixels of 100 share one with a pixel of 105 or 106.
    const others = Array.from({ length: 15 }, (_, i) => color(i < 7 ? i * 12 : 142 + i * 8));
    const nearby = [100, 100, 100, close].map(color);

    expect(roundtrip([...others, ...nearby], 4).colors).toEqual([
      ...others,
      ...nearby.map(() => color(merged)),
    ]);
  });

  it("stays close to an image with more colors than it counts one by one", () => {
    // 65,536 colors. The best 256 entries split this square into tiles of 16 x 16 colors, whose
    // mean squared error is 2 * (16 ** 2 - 1) / 12 = 42.5 per pixel.
    const colors = Array.from({ length: 1 << 16 }, (_, i): Rgb => [i & 0xff, i >> 8, 40]);

    const result = roundtrip(colors, 8);

    const error = colors.reduce((sum, color, i) => {
      const [red = 0, green = 0, blue = 0] = result.colors[i] ?? [];
      return sum + (red - color[0]) ** 2 + (green - color[1]) ** 2 + (blue - color[2]) ** 2;
    }, 0);
    expect(result.paletteSize).toBe(256);
    expect(error / colors.length).toBeLessThan(44);
  });

  it("still writes 1-bit files in white and black", () => {
    expect(
      roundtrip(
        [
          [200, 40, 40],
          [250, 250, 90],
        ],
        1,
      ).colors,
    ).toEqual([
      [0, 0, 0],
      [255, 255, 255],
    ]);
  });
});
