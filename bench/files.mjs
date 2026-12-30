// The files every library gets, with the colors that must come out. Built by hand, so that no
// library under test has a say in what is right.
import { buildBmp } from "../test/helpers.ts";

const SIZE = 1000;

/** Rows of a file are padded to four bytes. */
function pack(width, height, bytesPerPixel, write) {
  const stride = Math.ceil((width * bytesPerPixel) / 4) * 4;
  const bytes = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      write(bytes, (height - 1 - y) * stride + x * bytesPerPixel, x, y);
    }
  }
  return bytes;
}

const color = (x, y) => [(x * 7 + y) & 0xff, (x + y * 3) & 0xff, (x ^ y) & 0xff];
const palette = Array.from({ length: 256 }, (_, i) => ({
  red: i,
  green: 255 - i,
  blue: (i * 7) & 0xff,
  quad: 0,
}));
const indexAt = (x, y) => ((x >> 3) + y) & 0xff;
const indexed = (x, y) => {
  const { red, green, blue } = palette[indexAt(x, y)];
  return [red, green, blue];
};

function rle8(width, height) {
  const bytes = [];
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < width; x += 8) bytes.push(Math.min(8, width - x), indexAt(x, y));
    bytes.push(0, 0);
  }
  bytes.push(0, 1);
  return bytes;
}

/** GIMP and current Windows tools write this longer header. */
function withV5Header(file) {
  const out = new Uint8Array(file.length + 84);
  out.set(file.subarray(0, 54));
  out.set(file.subarray(54), 138);
  const view = new DataView(out.buffer);
  view.setUint32(2, out.length, true);
  view.setUint32(10, 138, true);
  view.setUint32(14, 124, true);
  // Masks and color space, as GIMP writes them.
  [0xff0000, 0xff00, 0xff, 0xff000000, 0x73524742].forEach((value, i) =>
    view.setUint32(54 + i * 4, value, true),
  );
  return out;
}

const base = { width: SIZE, height: SIZE };
const bgr = (bytes, at, x, y) => bytes.set(color(x, y).toReversed(), at);
const rgb24 = buildBmp({ ...base, bitPP: 24, pixels: pack(SIZE, SIZE, 3, bgr) });
const oddWidth = SIZE - 1;

export const files = {
  "24-bit": { ...base, color, bytes: rgb24 },
  "24-bit, odd width": {
    width: oddWidth,
    height: SIZE,
    color,
    bytes: buildBmp({
      width: oddWidth,
      height: SIZE,
      bitPP: 24,
      pixels: pack(oddWidth, SIZE, 3, bgr),
    }),
  },
  "24-bit, V5 header": { ...base, color, bytes: withV5Header(rgb24) },
  "32-bit": {
    ...base,
    color,
    bytes: buildBmp({
      ...base,
      bitPP: 32,
      pixels: pack(SIZE, SIZE, 4, (bytes, at, x, y) =>
        bytes.set([...color(x, y).toReversed(), 255], at),
      ),
    }),
  },
  "16-bit RGB565": {
    ...base,
    color,
    // Libraries expand 5 bits to 8 in two common ways, which differ by up to 7.
    tolerance: 8,
    bytes: buildBmp({
      ...base,
      bitPP: 16,
      compress: 3,
      masks: [0xf800, 0x07e0, 0x001f],
      pixels: pack(SIZE, SIZE, 2, (bytes, at, x, y) => {
        const [red, green, blue] = color(x, y);
        const value = ((red >> 3) << 11) | ((green >> 2) << 5) | (blue >> 3);
        bytes.set([value & 0xff, value >> 8], at);
      }),
    }),
  },
  "8-bit palette": {
    ...base,
    color: indexed,
    bytes: buildBmp({
      ...base,
      bitPP: 8,
      palette,
      pixels: pack(SIZE, SIZE, 1, (bytes, at, x, y) => {
        bytes[at] = indexAt(x, y);
      }),
    }),
  },
  "8-bit RLE": {
    ...base,
    color: indexed,
    bytes: buildBmp({ ...base, bitPP: 8, compress: 1, palette, pixels: rle8(SIZE, SIZE) }),
  },
};

/** 70 bytes that claim 10000 x 10000 pixels (CVE-2026-134852). */
export const bomb = buildBmp({
  width: 10_000,
  height: 10_000,
  bitPP: 24,
  pixels: new Array(16).fill(0),
});
