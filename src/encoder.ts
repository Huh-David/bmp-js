import { FILE_HEADER_SIZE, INFO_HEADER_SIZE, rowStride } from "./binary";
import type { BmpImageData, BmpPaletteColor, EncodeOptions, EncodedBmp } from "./types";

const BYTES_PER_PIXEL_ABGR = 4;
const SUPPORTED_BIT_DEPTHS: readonly number[] = [1, 4, 8, 16, 24, 32];
/** Bounds the memory of the color lookup for images with millions of distinct colors. */
const MAX_CACHED_COLORS = 1 << 16;

type ResolvedEncodeOptions = Required<Pick<EncodeOptions, "orientation" | "bitPP">> & {
  palette: BmpPaletteColor[];
};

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
      palette: [],
    };
  }

  return {
    orientation: qualityOrOptions.orientation ?? "top-down",
    bitPP: qualityOrOptions.bitPP ?? 24,
    palette: qualityOrOptions.palette ?? [],
  };
}

/** @internal Use `encode`; exported for compatibility. */
class BmpEncoder {
  private readonly pixelData: Uint8Array;
  private readonly width: number;
  private readonly height: number;
  private readonly options: ResolvedEncodeOptions;
  private readonly palette: BmpPaletteColor[];
  private readonly paletteIndexByColor = new Map<number, number>();

  constructor(imgData: BmpImageData, options: ResolvedEncodeOptions) {
    this.pixelData = imgData.data;
    this.width = imgData.width;
    this.height = imgData.height;
    this.options = options;
    this.palette = this.normalizePalette(options);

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
        `Image data is too short: expected at least ${minLength} bytes for ${this.width}x${this.height} ABGR data.`,
      );
    }
  }

  private normalizePalette(options: ResolvedEncodeOptions): BmpPaletteColor[] {
    if (options.bitPP === 1) {
      const palette = options.palette.length
        ? options.palette
        : [
            { red: 255, green: 255, blue: 255, quad: 0 },
            { red: 0, green: 0, blue: 0, quad: 0 },
          ];
      this.validatePalette(options.bitPP, palette);
      return palette;
    }

    if (options.bitPP === 4 || options.bitPP === 8) {
      if (options.palette.length === 0) {
        throw new Error(`Encoding ${options.bitPP}-bit BMP requires a non-empty palette.`);
      }
      this.validatePalette(options.bitPP, options.palette);
      return options.palette;
    }

    return [];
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
    const a = this.pixelData[source] ?? 0xff;
    const b = this.pixelData[source + 1] ?? 0;
    const g = this.pixelData[source + 2] ?? 0;
    const r = this.pixelData[source + 3] ?? 0;
    const key = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
    const known = this.paletteIndexByColor.get(key);
    if (known !== undefined) {
      return known;
    }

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
    this.paletteIndexByColor.set(key, bestIndex);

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
    this.forEachRow(pixelOffset, (source, target) => {
      for (let x = 0; x < this.width; x += 1) {
        const from = source + x * BYTES_PER_PIXEL_ABGR;
        const b = this.pixelData[from + 1] ?? 0;
        const g = this.pixelData[from + 2] ?? 0;
        const r = this.pixelData[from + 3] ?? 0;

        view.setUint16(
          target + x * 2,
          (((r >> 3) & 0x1f) << 10) | (((g >> 3) & 0x1f) << 5) | ((b >> 3) & 0x1f),
          true,
        );
      }
    });
  }

  private encode24Bit(output: Uint8Array, pixelOffset: number): void {
    this.forEachRow(pixelOffset, (source, target) => {
      for (let x = 0; x < this.width; x += 1) {
        const from = source + x * BYTES_PER_PIXEL_ABGR;
        const to = target + x * 3;

        output[to] = this.pixelData[from + 1] ?? 0;
        output[to + 1] = this.pixelData[from + 2] ?? 0;
        output[to + 2] = this.pixelData[from + 3] ?? 0;
      }
    });
  }

  private encode32Bit(output: Uint8Array, pixelOffset: number): void {
    this.forEachRow(pixelOffset, (source, target) => {
      for (let x = 0; x < this.width; x += 1) {
        const from = source + x * BYTES_PER_PIXEL_ABGR;
        const to = target + x * 4;

        output[to] = this.pixelData[from + 1] ?? 0;
        output[to + 1] = this.pixelData[from + 2] ?? 0;
        output[to + 2] = this.pixelData[from + 3] ?? 0;
        output[to + 3] = this.pixelData[from] ?? 0xff;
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
        this.encode24Bit(output, offset);
        break;
      case 32:
        this.encode32Bit(output, offset);
        break;
    }

    return output;
  }
}

/** Encode ABGR pixels as a BMP file. A number as second argument is ignored, as in bmp-js. */
export function encode(
  imgData: BmpImageData,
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
