// How to call each library: `decode` returns { data, order }, `encode` takes the picture in the
// layout the library documents. `order` names the bytes of one pixel.
export const libraries = {
  "@huh-david/bmp-js": async () => {
    const { decode, encode } = await import("../dist/index.js");
    return {
      decode: (bytes) => ({ data: decode(bytes).data, order: "ABGR" }),
      encode: { order: "ABGR", run: (image) => encode(image).data },
    };
  },
  "bmp-js": async () => {
    const { default: bmp } = await import("bmp-js");
    return {
      decode: (bytes) => ({ data: bmp.decode(Buffer.from(bytes.buffer)).data, order: "ABGR" }),
      encode: { order: "ABGR", run: (image) => bmp.encode(image).data },
    };
  },
  "bmp-ts": async () => {
    const { decode, encode } = await import("bmp-ts");
    return {
      decode: (bytes) => ({ data: decode(Buffer.from(bytes.buffer)).data, order: "ABGR" }),
      encode: { order: "ABGR", run: (image) => encode({ ...image, bitPP: 24 }).data },
    };
  },
  "fast-bmp": async () => {
    const { decode, encode } = await import("fast-bmp");
    return {
      decode: (bytes) => {
        const { data, channels } = decode(bytes);
        return { data, order: { 1: "V", 3: "RGB", 4: "RGBA" }[channels] };
      },
      encode: {
        order: "RGB",
        run: (image) => encode({ ...image, bitsPerPixel: 24, components: 3, channels: 3 }),
      },
    };
  },
  "@nktkas/bmp": async () => {
    const { decode, encode } = await import("@nktkas/bmp");
    return {
      decode: (bytes) => {
        const { data, channels } = decode(bytes);
        return { data, order: { 1: "V", 3: "RGB", 4: "RGBA" }[channels] };
      },
      encode: { order: "RGB", run: (image) => encode({ ...image, channels: 3 }) },
    };
  },
  "@stacksjs/ts-bmp": async () => {
    const { decode, encode } = await import("@stacksjs/ts-bmp");
    return {
      decode: (bytes) => ({ data: decode(bytes).data, order: "RGBA" }),
      encode: { order: "RGBA", run: (image) => encode(image, { bitsPerPixel: 24 }) },
    };
  },
  "decode-bmp": async () => {
    const { default: decode } = await import("decode-bmp");
    return { decode: (bytes) => ({ data: decode(bytes).data, order: "RGBA" }) };
  },
  "@cwasm/nsbmp (WebAssembly)": async () => {
    const { decode } = await import("@cwasm/nsbmp");
    return { decode: (bytes) => ({ data: decode(bytes).data, order: "RGBA" }) };
  },
};
