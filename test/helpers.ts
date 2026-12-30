import type { BmpPaletteColor, DecodedBmp } from "../src/index";

const rgb = (red: number, green: number, blue: number): BmpPaletteColor => ({
  red,
  green,
  blue,
  quad: 0,
});

/** Palette index 0..4. White is left out on purpose: the decoder paints missing pixels white. */
export const PALETTE = [
  rgb(0, 0, 0),
  rgb(255, 0, 0),
  rgb(0, 255, 0),
  rgb(0, 0, 255),
  rgb(255, 255, 0),
];

const LETTERS = new Map([
  ["255,0,0,0", "K"],
  ["255,0,0,255", "R"],
  ["255,0,255,0", "G"],
  ["255,255,0,0", "B"],
  ["255,0,255,255", "Y"],
  ["255,255,255,255", "."],
]);

/** Draws an ABGR image as one string per row, top row first; "." is white, "?" any other color. */
export function draw(image: Pick<DecodedBmp, "data" | "width" | "height">): string[] {
  return Array.from({ length: image.height }, (_, y) =>
    Array.from({ length: image.width }, (_unused, x) => {
      const base = (y * image.width + x) * 4;
      return LETTERS.get(image.data.subarray(base, base + 4).join(",")) ?? "?";
    }).join(""),
  );
}

export interface BmpParts {
  width: number;
  height: number;
  bitPP: number;
  /** File bytes of the pixel area, including row padding. */
  pixels: number[];
  compress?: number;
  palette?: BmpPaletteColor[];
  /** Written after the 40-byte header, as BITMAPINFOHEADER files do. */
  masks?: number[];
  /** 12 writes an OS/2 core header with three-byte palette entries. */
  headerSize?: 12 | 40;
}

/** Writes a BMP file by hand, independent of the encoder under test. */
export function buildBmp(parts: BmpParts): Uint8Array {
  const { width, height, bitPP, pixels, palette = [], masks = [], headerSize = 40 } = parts;
  const entrySize = headerSize === 12 ? 3 : 4;
  const offset = 14 + headerSize + masks.length * 4 + palette.length * entrySize;
  const bytes = new Uint8Array(offset + pixels.length);
  const view = new DataView(bytes.buffer);

  bytes.set([0x42, 0x4d]);
  view.setUint32(2, bytes.length, true);
  view.setUint32(10, offset, true);
  view.setUint32(14, headerSize, true);

  if (headerSize === 12) {
    view.setUint16(18, width, true);
    view.setUint16(20, height, true);
    view.setUint16(22, 1, true);
    view.setUint16(24, bitPP, true);
  } else {
    view.setInt32(18, width, true);
    view.setInt32(22, height, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, bitPP, true);
    view.setUint32(30, parts.compress ?? 0, true);
    view.setUint32(34, pixels.length, true);
    view.setUint32(46, palette.length, true);
  }

  masks.forEach((mask, i) => view.setUint32(14 + headerSize + i * 4, mask, true));
  palette.forEach(({ red, green, blue }, i) => {
    bytes.set([blue, green, red], 14 + headerSize + masks.length * 4 + i * entrySize);
  });
  bytes.set(pixels, offset);

  return bytes;
}
