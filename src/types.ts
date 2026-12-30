export interface BmpPaletteColor {
  red: number;
  green: number;
  blue: number;
  /** Fourth byte of a palette entry; reserved in most files and usually 0. */
  quad: number;
}

/** `Buffer` and all typed arrays are `ArrayBufferView`s. */
export type BmpBinaryInput = ArrayBuffer | ArrayBufferView;
export type EncodeBitDepth = 1 | 4 | 8 | 16 | 24 | 32;

export interface BmpImageData {
  /** Four bytes per pixel in ABGR order, top row first. */
  data: Uint8Array;
  width: number;
  height: number;
}

/** Pixels for `encode`. The `ImageData` of a canvas fits as it is, with `fromRGBA`. */
export interface BmpEncodeInput {
  /** Four bytes per pixel in ABGR order, or RGBA with `fromRGBA`; top row first. */
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

export interface EncodeOptions {
  /** The pixels are in RGBA instead of ABGR order. Default: `false`. */
  fromRGBA?: boolean;
  /** Row order in the file. Default: `"top-down"`. */
  orientation?: "top-down" | "bottom-up";
  /** Bits per pixel in the file. Default: 24. */
  bitPP?: EncodeBitDepth;
  /**
   * Colors for 1, 4 and 8 bits; pixels take the nearest one. Default: white and black for 1 bit,
   * otherwise the colors that fit the image best.
   */
  palette?: BmpPaletteColor[];
}

export interface DecodeOptions {
  /** Read 16-bit RGB555 pixels as ARGB1555: the top bit is alpha. Default: `false`. */
  treat16BitAs15BitAlpha?: boolean;
  /** Return RGBA instead of ABGR. Default: `false`. */
  toRGBA?: boolean;
  /**
   * Throw for images with more pixels, before memory for them is taken. Default: 100 million.
   * Use `Infinity` for no limit.
   */
  maxPixels?: number;
}

export type DecodeColorOptions = Omit<DecodeOptions, "toRGBA">;

export interface EncodedBmp {
  /** The complete BMP file. */
  data: Uint8Array;
  width: number;
  height: number;
}

export interface DecodedBmp {
  fileSize: number;
  reserved: number;
  /** Position of the pixel data in the file. */
  offset: number;
  headerSize: number;
  width: number;
  /** Always positive, also for top-down files. */
  height: number;
  planes: number;
  /** Bits per pixel; 15 for 16-bit files read with `treat16BitAs15BitAlpha`. */
  bitPP: number;
  /** Compression field of the header: 0 none, 1 RLE8, 2 RLE4, 3 and 6 bit masks. */
  compress: number;
  rawSize: number;
  /** Horizontal resolution in pixels per meter. */
  hr: number;
  /** Vertical resolution in pixels per meter. */
  vr: number;
  colors: number;
  importantColors: number;
  /** Only for 1, 4 and 8 bits per pixel. */
  palette?: BmpPaletteColor[];
  /** Four bytes per pixel, top row first; ABGR unless RGBA was requested. */
  data: Uint8Array;
  /** Returns `data`; kept for code written for the original bmp-js. */
  getData(): Uint8Array;
}

export interface DecodedRgb extends BmpImageData {
  /** Three bytes per pixel in RGB order, top row first. */
  data: Uint8Array;
  channels: 3;
  format: "rgb";
}
