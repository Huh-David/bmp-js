import { describe, expect, it } from "vitest";

import { decode } from "../src/index";

// Minimal repros posted on the original shaozilee/bmp-js tracker; bmp-js@0.1.0 fails on both.
const fromBase64 = (value: string) => Uint8Array.from(Buffer.from(value, "base64"));

describe("upstream bmp-js regressions", () => {
  it("reads the palette after a BITMAPV4HEADER (shaozilee/bmp-js#39)", () => {
    const bytes = fromBase64(
      "Qk2OAAAAAAAAAIoAAABsAAAAAQAAAAEAAAABAAQAAAAAAAQAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEJHUnMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/AAAAAAAAAAAAEAAAAA==",
    );
    const image = decode(bytes);
    expect([image.width, image.height]).toEqual([1, 1]);
    expect(Array.from(image.data)).toEqual([0xff, 0x00, 0x00, 0xff]);
  });

  it("reads three masks for 16-bit BI_BITFIELDS after a BITMAPINFOHEADER (shaozilee/bmp-js#19)", () => {
    const bytes = fromBase64(
      "Qk1GAAAAAAAAAEIAAAAoAAAAAQAAAAEAAAABABAAAwAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAPgAAOAHAAAfAAAAAPgAAA==",
    );
    const image = decode(bytes);
    expect([image.width, image.height]).toEqual([1, 1]);
    // ABGR: opaque, no blue/green, 5-bit red expanded to 8 bits.
    expect(Array.from(image.data)).toEqual([0xff, 0x00, 0x00, 0xf8]);
  });
});
