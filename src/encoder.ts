import { FILE_HEADER_SIZE, INFO_HEADER_SIZE, rowStride, toUint8Array } from "./binary";
import { createPalette } from "./palette";
import type { BmpEncodeInput, BmpPaletteColor, EncodeOptions, EncodedBmp } from "./types";

const BYTES_PER_PIXEL_ABGR = 4;
const SUPPORTED_BIT_DEPTHS: readonly number[] = [1, 4, 8, 16, 24, 32];
/** Bounds the memory of the color lookup for images with millions of distinct colors. */
const MAX_CACHED_COLORS = 1 << 16;

/** Copies RGBA pixels as ABGR; one pass here keeps the row loops free of a second byte order. */
function reverseChannels(rgba: Uint8Array): Uint8Array {
  const abgr = new Uint8Array(rgba.length - (rgba.length % BYTES_PER_PIXEL_ABGR));
  const source = new DataView(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  const target = new DataView(abgr.buffer);

  for (let i = 0; i < abgr.length; i += BYTES_PER_PIXEL_ABGR) {
    target.setUint32(i, source.getUint32(i, false), true);
  }

  return abgr;
}

type ResolvedEncodeOptions = Pick<EncodeOptions, "palette" | "fromRGBA"> &
  Required<Pick<EncodeOptions, "orientation" | "bitPP">>;

function assertPositiveInteger(name: string, value: number): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

function normalizeEncodeOptions(qualityOrOptions?: number | EncodeOptions): ResolvedEncodeOptions {
  if (typeof qualityOrOptions === "number" || typeof qualityOrOptions === "undefined") {
    return {
      orientation: "top-down",
      bitPP: 24,
    };
  }

  return {
    orientation: qualityOrOptions.orientation ?? "top-down",
    bitPP: qualityOrOptions.bitPP ?? 24,
    ...(qualityOrOptions.palette && { palette: qualityOrOptions.palette }),
    fromRGBA: qualityOrOptions.fromRGBA ?? false,
  };
}

/** @internal Use `encode`; exported for compatibility. */
class BmpEncoder {
  private readonly pixelData: Uint8Array;
  private readonly pixelView: DataView;
  private readonly width: number;
  private readonly height: number;
  private readonly options: ResolvedEncodeOptions;
  private readonly palette: BmpPaletteColor[];
  private readonly paletteIndexByColor = new Map<number, number>();

  constructor(imgData: BmpEncodeInput, options: ResolvedEncodeOptions) {
    // JavaScript callers may pass a plain array.
    const { data } = imgData;
    const bytes = data.BYTES_PER_ELEMENT === 1 ? toUint8Array(data) : Uint8Array.from(data);
    this.pixelData = options.fromRGBA ? reverseChannels(bytes) : bytes;
    const { buffer, byteOffset, byteLength } = this.pixelData;
    this.pixelView = new DataView(buffer, byteOffset, byteLength);
    this.width = imgData.width;
    this.height = imgData.height;
    this.options = options;

    assertPositiveInteger("width", this.width);
    assertPositiveInteger("height", this.height);

    if (!SUPPORTED_BIT_DEPTHS.includes(this.options.bitPP)) {
      throw new Error(
        `Unsupported encode bit depth: ${this.options.bitPP}. Supported: 1, 4, 8, 16, 24, 32.`,
      );
    }

    const minLength = this.width * this.height * BYTES_PER_PIXEL_ABGR;
    if (this.pixelData.length < minLength) {
      throw new Error(
        `Image data is too short: expected at least ${minLength} bytes for ${this.width}x${this.height} ${options.fromRGBA ? "RGBA" : "ABGR"} data.`,
      );
    }

    this.palette = this.resolvePalette(options);
  }

  private resolvePalette({ bitPP, palette }: ResolvedEncodeOptions): BmpPaletteColor[] {
    if (bitPP !== 1 && bitPP !== 4 && bitPP !== 8) {
      return [];
    }

    // An empty palette has always meant the default for 1 bit and an error for 4 and 8 bits.
    if (bitPP === 1 && !palette?.length) {
      return [
        { red: 255, green: 255, blue: 255, quad: 0 },
        { red: 0, green: 0, blue: 0, quad: 0 },
      ];
    }

    if (palette === undefined) {
      return createPalette(this.pixelView, this.width * this.height, 1 << bitPP);
    }

    if (palette.length === 0) {
      throw new Error(`Encoding ${bitPP}-bit BMP requires a non-empty palette.`);
    }
    this.validatePalette(bitPP, palette);
    return palette;
  }

  private validatePalette(bitPP: 1 | 4 | 8, palette: BmpPaletteColor[]): void {
    const maxSize = 1 << bitPP;
    if (palette.length === 0 || palette.length > maxSize) {
      throw new Error(
        `Palette size ${palette.length} is invalid for ${bitPP}-bit BMP. Expected 1..${maxSize}.`,
      );
    }

    for (const color of palette) {
      this.validateChannel("palette.red", color.red);
      this.validateChannel("palette.green", color.green);
      this.validateChannel("palette.blue", color.blue);
      this.validateChannel("palette.quad", color.quad);
    }
  }

  private validateChannel(name: string, value: number): void {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new Error(`${name} must be an integer between 0 and 255.`);
    }
  }

  private sourceY(fileRow: number): number {
    return this.options.orientation === "top-down" ? fileRow : this.height - 1 - fileRow;
  }

  /**
   * Images repeat few colors many times, so each color is compared with the palette only once.
   * Ties go to the first entry.
   */
  private findPaletteIndex(source: number): number {
    const pixel = this.pixelView.getUint32(source, true);
    const known = this.paletteIndexByColor.get(pixel);
    if (known !== undefined) {
      return known;
    }

    const a = pixel & 0xff;
    const b = (pixel >>> 8) & 0xff;
    const g = (pixel >>> 16) & 0xff;
    const r = pixel >>> 24;
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let i = 0; i < this.palette.length; i += 1) {
      const color = this.palette[i]!;
      const dr = color.red - r;
      const dg = color.green - g;
      const db = color.blue - b;
      const da = color.quad - a;
      const distance = dr * dr + dg * dg + db * db + da * da;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }

    if (this.paletteIndexByColor.size >= MAX_CACHED_COLORS) {
      this.paletteIndexByColor.clear();
    }
    this.paletteIndexByColor.set(pixel, bestIndex);

    return bestIndex;
  }

  private writePalette(output: Uint8Array, paletteOffset: number): void {
    for (let i = 0; i < this.palette.length; i += 1) {
      const color = this.palette[i]!;
      const base = paletteOffset + i * 4;
      output[base] = color.blue;
      output[base + 1] = color.green;
      output[base + 2] = color.red;
      output[base + 3] = color.quad;
    }
  }

  /** Calls `encodeRow` with the start of each source row and of the file row it is stored in. */
  private forEachRow(pixelOffset: number, encodeRow: (source: number, target: number) => void) {
    const stride = rowStride(this.width, this.options.bitPP);

    for (let fileRow = 0; fileRow < this.height; fileRow += 1) {
      const source = this.sourceY(fileRow) * this.width * BYTES_PER_PIXEL_ABGR;
      encodeRow(source, pixelOffset + fileRow * stride);
    }
  }

  private encodeIndexed(output: Uint8Array, pixelOffset: number, bits: 1 | 4 | 8): void {
    const pixelsPerByte = 8 / bits;

    this.forEachRow(pixelOffset, (source, target) => {
      for (let x = 0; x < this.width; x += pixelsPerByte) {
        const pixelsInByte = Math.min(pixelsPerByte, this.width - x);
        let packed = 0;
        for (let i = 0; i < pixelsInByte; i += 1) {
          const index = this.findPaletteIndex(source + (x + i) * BYTES_PER_PIXEL_ABGR);
          packed |= index << (8 - bits * (i + 1));
        }
        output[target + x / pixelsPerByte] = packed;
      }
    });
  }

  private encode16Bit(view: DataView, pixelOffset: number): void {
    const { pixelView, width } = this;

    this.forEachRow(pixelOffset, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const pixel = pixelView.getUint32(source + x * BYTES_PER_PIXEL_ABGR, true);
        const stored =
          ((pixel >>> 17) & 0x7c00) | ((pixel >>> 14) & 0x03e0) | ((pixel >>> 11) & 0x001f);
        view.setUint16(target + x * 2, stored, true);
      }
    });
  }

  private encode24Bit(view: DataView, pixelOffset: number): void {
    const { pixelView, width } = this;
    const widthInBlocks = width - (width % 4);

    this.forEachRow(pixelOffset, (source, target) => {
      let from = source;
      let to = target;
      // Four pixels are three 32-bit words, which is much faster than twelve single bytes.
      for (const end = source + widthInBlocks * 4; from < end; from += 16, to += 12) {
        const pixel1 = pixelView.getUint32(from, true);
        const pixel2 = pixelView.getUint32(from + 4, true);
        const pixel3 = pixelView.getUint32(from + 8, true);
        const pixel4 = pixelView.getUint32(from + 12, true);
        view.setUint32(to, (pixel1 >>> 8) | ((pixel2 & 0xff00) << 16), true);
        view.setUint32(to + 4, (pixel2 >>> 16) | ((pixel3 & 0xffff00) << 8), true);
        view.setUint32(to + 8, (pixel3 >>> 24) | (pixel4 & 0xffffff00), true);
      }
      for (const end = source + width * 4; from < end; from += 4, to += 3) {
        const pixel = pixelView.getUint32(from, true);
        view.setUint16(to, pixel >>> 8, true);
        view.setUint8(to + 2, pixel >>> 24);
      }
    });
  }

  private encode32Bit(view: DataView, pixelOffset: number): void {
    const { pixelView, width } = this;

    this.forEachRow(pixelOffset, (source, target) => {
      for (let i = 0; i < width * 4; i += 4) {
        // Moving alpha to the end turns ABGR into the stored BGRA.
        const pixel = pixelView.getUint32(source + i, true);
        view.setUint32(target + i, (pixel >>> 8) | (pixel << 24), true);
      }
    });
  }

  encode(): Uint8Array {
    const imageSize = rowStride(this.width, this.options.bitPP) * this.height;
    const paletteSize = this.palette.length * 4;
    const offset = FILE_HEADER_SIZE + INFO_HEADER_SIZE + paletteSize;
    const totalSize = offset + imageSize;
    const output = new Uint8Array(totalSize);
    const view = new DataView(output.buffer, output.byteOffset, output.byteLength);

    // BITMAPFILEHEADER
    output[0] = 0x42; // B
    output[1] = 0x4d; // M
    view.setUint32(2, totalSize, true);
    view.setUint32(6, 0, true);
    view.setUint32(10, offset, true);

    // BITMAPINFOHEADER
    view.setUint32(14, INFO_HEADER_SIZE, true);
    view.setInt32(18, this.width, true);
    const signedHeight = this.options.orientation === "top-down" ? -this.height : this.height;
    view.setInt32(22, signedHeight, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, this.options.bitPP, true);
    view.setUint32(30, 0, true);
    view.setUint32(34, imageSize, true);
    view.setUint32(38, 0, true);
    view.setUint32(42, 0, true);
    view.setUint32(46, this.palette.length, true);
    view.setUint32(50, 0, true);

    if (this.palette.length > 0) {
      this.writePalette(output, FILE_HEADER_SIZE + INFO_HEADER_SIZE);
    }

    switch (this.options.bitPP) {
      case 1:
      case 4:
      case 8:
        this.encodeIndexed(output, offset, this.options.bitPP);
        break;
      case 16:
        this.encode16Bit(view, offset);
        break;
      case 24:
        this.encode24Bit(view, offset);
        break;
      case 32:
        this.encode32Bit(view, offset);
        break;
    }

    return output;
  }
}

/** Encode pixels as a BMP file, by default from ABGR. A number as second argument is ignored, as in bmp-js. */
export function encode(
  imgData: BmpEncodeInput,
  qualityOrOptions?: number | EncodeOptions,
): EncodedBmp {
  const options = normalizeEncodeOptions(qualityOrOptions);
  const encoder = new BmpEncoder(imgData, options);
  const data = encoder.encode();

  return {
    data,
    width: imgData.width,
    height: imgData.height,
  };
}

export { BmpEncoder };
