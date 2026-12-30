import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { decode } from "../src/index";
import { buildBmp } from "./helpers";

const bmp = buildBmp({ width: 1, height: 1, bitPP: 24, pixels: [1, 2, 3, 0] });
const pixel = [255, 1, 2, 3];

function patched(offset: number, value: number, size: 2 | 4 = 4): Uint8Array {
  const copy = bmp.slice();
  const view = new DataView(copy.buffer);
  if (size === 2) view.setUint16(offset, value, true);
  else view.setUint32(offset, value, true);
  return copy;
}

describe("decode input", () => {
  it("accepts views that start inside a larger buffer", () => {
    const larger = new Uint8Array(bmp.length + 20).fill(0xee);
    larger.set(bmp, 7);

    expect(Array.from(decode(larger.subarray(7)).data)).toEqual(pixel);
    expect(Array.from(decode(new DataView(larger.buffer, 7)).data)).toEqual(pixel);
  });

  it("accepts an ArrayBuffer, also one from another realm", () => {
    const foreign: ArrayBuffer = runInNewContext(`new ArrayBuffer(${bmp.length})`);
    new Uint8Array(foreign).set(bmp);

    expect(Array.from(decode(bmp.slice().buffer).data)).toEqual(pixel);
    expect(Array.from(decode(foreign).data)).toEqual(pixel);
  });

  it("reads a negative width as its absolute value", () => {
    const decoded = decode(patched(18, -1 >>> 0));

    expect(decoded.width).toBe(1);
    expect(Array.from(decoded.data)).toEqual(pixel);
  });

  it("exposes the pixels through getData as the original bmp-js does", () => {
    const decoded = decode(bmp);

    expect(decoded.getData()).toBe(decoded.data);
  });
});

describe("decode errors", () => {
  it.each([
    ["another file signature", patched(0, 0x4d43, 2), "Invalid BMP file signature"],
    ["a pixel offset inside the file header", patched(10, 13), "Invalid pixel data offset: 13"],
    ["header sizes between CORE and INFO", patched(14, 20), "Unsupported DIB header size: 20"],
    ["an unknown bit depth", patched(28, 48, 2), "Unsupported BMP bit depth: 48"],
    ["a zero width", patched(18, 0), "Invalid BMP dimensions: 0x1"],
    ["a zero height", patched(22, 0), "Invalid BMP dimensions: 1x0"],
    ["missing pixel rows", patched(22, 2), "out-of-range while reading 24-bit row"],
  ])("rejects %s", (_name, bytes, message) => {
    expect(() => decode(bytes)).toThrow(message);
  });

  // A failed allocation would surface as "Invalid typed array length" instead.
  it("compares the claimed size with the file before it allocates the image", () => {
    const huge = patched(18, 0x7fffffff);
    new DataView(huge.buffer).setInt32(22, 0x7fffffff, true);

    expect(() => decode(huge)).toThrow("out-of-range while reading 24-bit row");
  });
});
