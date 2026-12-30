import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { decode } from "../decoder";
import { encode } from "../encoder";
import type { DecodeOptions, EncodeOptions } from "../types";
import { InvalidSharpRawInputError, NotBmpInputError, SharpModuleLoadError } from "./errors";
import type {
  BmpSharpInput,
  DecodeForSharpInput,
  DecodedSharpInput,
  EncodeBmpOptions,
  PixelSource,
  SharpInstance,
  SharpFromBmpOptions,
  SharpModule,
  SharpRawDescriptor,
  SharpRawFlatLike,
  SharpRawInfo,
  SharpRawLike,
} from "./types";

/**
 * Reads `import.meta.url` without letting the CJS build trip over it.
 *
 * Bundlers rewrite `import.meta` in CJS output rather than failing the build,
 * and the replacement is not guaranteed to yield a usable `file:` URL, so the
 * result is treated as untrusted in both formats.
 */
function importMetaUrl(): string | undefined {
  try {
    const url: unknown = import.meta.url;
    return typeof url === "string" ? url : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolution base for the optional `sharp` peer dependency.
 *
 * Optional peers must resolve relative to *this module*, never the caller's
 * working directory: an ESM consumer started from a different cwd (systemd
 * units, container WORKDIRs, monorepo task runners) would otherwise fail to
 * find an installed `sharp`.
 *
 * The base is derived per format without the bundler's `shims` option, which injected
 * an eager `fileURLToPath(import.meta.url)` into the chunk shared with the
 * browser-safe main entry and broke bundlers that polyfill `url`. In CJS
 * `__filename` is real; in ESM `import.meta.url` is, and it is converted only
 * when a base is actually needed. `process.cwd()` survives as a last-resort
 * fallback for bundler output that provides neither.
 */
function resolveRequireBase(): string {
  // `typeof` keeps this a ReferenceError-free probe in ESM, where the binding
  // does not exist at all.
  if (typeof __filename === "string" && __filename.length > 0) {
    return __filename;
  }

  // `import.meta` is a syntax error in CJS, so it is reached only through the
  // ESM branch that the bundler keeps after format-specific dead-code elimination.
  const metaUrl = importMetaUrl();

  if (metaUrl !== undefined && metaUrl.startsWith("file:")) {
    return fileURLToPath(metaUrl);
  }

  return `${process.cwd()}/package.json`;
}

/**
 * Built on first use so that merely importing this entry never touches
 * `node:module` or `node:url` resolution.
 */
let cachedRequire: NodeRequire | undefined;

function getRequire(): NodeRequire {
  cachedRequire ??= createRequire(resolveRequireBase());
  return cachedRequire;
}

/** More lenient than the core: the adapter has always accepted plain number arrays from JavaScript. */
function toUint8Array(input: PixelSource): Uint8Array {
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }

  return new Uint8Array(input);
}

function toAbgrData(input: Uint8Array, channels: 3 | 4): Uint8Array {
  const pixelCount = Math.floor(input.length / channels);
  const output = new Uint8Array(pixelCount * 4);

  for (let src = 0, dst = 0; src < input.length; src += channels, dst += 4) {
    const red = input[src] ?? 0;
    const green = input[src + 1] ?? 0;
    const blue = input[src + 2] ?? 0;
    const alpha = channels === 4 ? (input[src + 3] ?? 0xff) : 0xff;

    output[dst] = alpha;
    output[dst + 1] = blue;
    output[dst + 2] = green;
    output[dst + 3] = red;
  }

  return output;
}

function loadSharpModule(sharpModule?: SharpModule): SharpModule {
  if (sharpModule) {
    return sharpModule;
  }

  try {
    const loaded = getRequire()("sharp") as SharpModule | { default?: SharpModule };

    if (typeof loaded === "function") {
      return loaded;
    }

    if (loaded.default && typeof loaded.default === "function") {
      return loaded.default;
    }

    throw new SharpModuleLoadError("Loaded 'sharp' module has an unexpected shape.");
  } catch (error) {
    if (error instanceof SharpModuleLoadError) {
      throw error;
    }

    throw new SharpModuleLoadError(undefined, { cause: error });
  }
}

function assertPositiveInteger(name: string, value: number): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new InvalidSharpRawInputError(`${name} must be a positive integer.`);
  }
}

function normalizeBitDepth(
  channels: 3 | 4,
  bitDepth?: EncodeBmpOptions["bitDepth"],
): 1 | 4 | 8 | 16 | 24 | 32 {
  if (bitDepth !== undefined) {
    return bitDepth;
  }

  return channels === 4 ? 32 : 24;
}

/** Second argument of `encodeFromSharp`: which of the two it is depends on the first argument. */
type InfoOrOptions = Partial<SharpRawInfo> & EncodeBmpOptions;

function normalizeEncodeFromSharpArgs(
  inputOrData: SharpRawLike | SharpRawFlatLike | PixelSource,
  infoOrOptions: InfoOrOptions = {},
  maybeOptions: EncodeBmpOptions = {},
): { data: Uint8Array; info: SharpRawInfo; options: EncodeBmpOptions } {
  if (typeof inputOrData === "object" && inputOrData !== null) {
    if ("info" in inputOrData) {
      return {
        data: toUint8Array(inputOrData.data),
        info: inputOrData.info,
        options: infoOrOptions,
      };
    }

    const isFlat = "data" in inputOrData;
    const { width, height, channels } = isFlat ? inputOrData : infoOrOptions;

    if (width !== undefined && height !== undefined && channels !== undefined) {
      return {
        data: toUint8Array(isFlat ? inputOrData.data : inputOrData),
        info: { width, height, channels },
        options: isFlat ? infoOrOptions : maybeOptions,
      };
    }
  }

  throw new InvalidSharpRawInputError(
    "Invalid encodeFromSharp input. Expected { data, info }, { data, width, height, channels }, or (data, info).",
  );
}

export function isBmp(input: unknown): input is BmpSharpInput {
  try {
    const bytes = toUint8Array(input as BmpSharpInput);
    return bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d;
  } catch {
    return false;
  }
}

export function decodeForSharp(
  input: DecodeForSharpInput,
  options: Pick<DecodeOptions, "maxPixels"> = {},
): DecodedSharpInput {
  const bytes = toUint8Array(input);

  if (!isBmp(bytes)) {
    throw new NotBmpInputError();
  }

  const decoded = decode(bytes, { ...options, toRGBA: true });
  const raw: SharpRawDescriptor & { channels: 4 } = {
    width: decoded.width,
    height: decoded.height,
    channels: 4,
  };

  return {
    data: decoded.data,
    raw,
    info: raw,
    width: decoded.width,
    height: decoded.height,
    channels: 4,
  };
}

/**
 * @deprecated Use decodeForSharp instead.
 */
export function toSharpInput(input: DecodeForSharpInput): DecodedSharpInput {
  return decodeForSharp(input);
}

export function sharpFromBmp(input: DecodeForSharpInput, sharpModule?: SharpModule): SharpInstance;
export function sharpFromBmp(options: SharpFromBmpOptions): SharpInstance;
export function sharpFromBmp(
  inputOrOptions: DecodeForSharpInput | SharpFromBmpOptions,
  sharpModule?: SharpModule,
): SharpInstance {
  const isOptions =
    typeof inputOrOptions === "object" && inputOrOptions !== null && "input" in inputOrOptions;
  const decoded = isOptions
    ? decodeForSharp(inputOrOptions.input, inputOrOptions)
    : decodeForSharp(inputOrOptions);
  const sharp = loadSharpModule(sharpModule ?? (isOptions ? inputOrOptions.sharp : undefined));

  return sharp(decoded.data, { raw: decoded.raw });
}

export function encodeFromSharp(input: SharpRawLike, options?: EncodeBmpOptions): Uint8Array;
export function encodeFromSharp(input: SharpRawFlatLike, options?: EncodeBmpOptions): Uint8Array;
export function encodeFromSharp(
  data: PixelSource,
  info: SharpRawInfo,
  options?: EncodeBmpOptions,
): Uint8Array;
export function encodeFromSharp(
  inputOrData: SharpRawLike | SharpRawFlatLike | PixelSource,
  infoOrOptions?: InfoOrOptions,
  maybeOptions?: EncodeBmpOptions,
): Uint8Array {
  const normalized = normalizeEncodeFromSharpArgs(inputOrData, infoOrOptions, maybeOptions);
  const data = normalized.data;
  const width = normalized.info.width;
  const height = normalized.info.height;
  const channels = normalized.info.channels;

  assertPositiveInteger("info.width", width);
  assertPositiveInteger("info.height", height);

  if (channels !== 3 && channels !== 4) {
    throw new InvalidSharpRawInputError(
      `Unsupported channel count: ${channels}. Expected channels to be 3 or 4.`,
    );
  }

  const expectedLength = width * height * channels;
  if (data.length !== expectedLength) {
    throw new InvalidSharpRawInputError(
      `Raw buffer length mismatch: expected ${expectedLength}, received ${data.length}.`,
    );
  }

  const bitDepth = normalizeBitDepth(channels, normalized.options.bitDepth);
  const encodeOptions: EncodeOptions = {
    bitPP: bitDepth,
    orientation: normalized.options.topDown ? "top-down" : "bottom-up",
  };

  if (normalized.options.palette) {
    encodeOptions.palette = normalized.options.palette;
  }

  return encode(
    {
      data: toAbgrData(data, channels),
      width,
      height,
    },
    encodeOptions,
  ).data;
}

export {
  InvalidSharpRawInputError,
  NotBmpInputError,
  SharpAdapterError,
  SharpModuleLoadError,
} from "./errors";
export type {
  BmpSharpInput,
  DecodeForSharpInput,
  DecodedSharpInput,
  EncodeBmpOptions,
  PixelSource,
  SharpInstance,
  SharpFromBmpOptions,
  SharpModule,
  SharpRawFlatLike,
  SharpRawDescriptor,
  SharpRawInfo,
  SharpRawLike,
} from "./types";
