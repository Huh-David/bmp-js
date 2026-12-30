import type { BmpPaletteColor, EncodeBitDepth } from "../types";

export type PixelSource = Uint8Array | ArrayBufferLike | ArrayBufferView;
export type SharpRawChannels = 3 | 4;

export interface SharpRawDescriptor {
  width: number;
  height: number;
  channels: SharpRawChannels;
  premultiplied?: boolean;
}

export interface SharpRgbaInfo {
  width: number;
  height: number;
  channels: 4;
  premultiplied?: boolean;
}

export interface DecodedSharpInput {
  data: Uint8Array;
  raw: SharpRgbaInfo;
  info: SharpRgbaInfo;
  width: number;
  height: number;
  channels: 4;
}

export interface SharpRawInfo {
  width: number;
  height: number;
  channels: number;
  premultiplied?: boolean;
}

export interface SharpRawLike {
  data: PixelSource;
  info: SharpRawInfo;
}

export interface SharpRawFlatLike {
  data: PixelSource;
  width: number;
  height: number;
  channels: number;
  premultiplied?: boolean;
}

export interface EncodeBmpOptions {
  bitDepth?: EncodeBitDepth;
  topDown?: boolean;
  palette?: BmpPaletteColor[];
}

export interface SharpFromBmpOptions {
  /** Same as the `maxPixels` option of `decode`. */
  maxPixels?: number;
  input: PixelSource;
  sharp?: SharpModule;
}

export type BmpSharpInput = PixelSource;
export type DecodeForSharpInput = PixelSource;
/** `sharp` itself: the default export for ES modules, the module for CommonJS. */
export type SharpModule = typeof import("sharp") extends { default: infer Default }
  ? Default
  : typeof import("sharp");
export type SharpInstance = ReturnType<SharpModule>;
