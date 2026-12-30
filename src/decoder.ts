import { createChannelReader } from "./bitfields";
import { FILE_HEADER_SIZE, INFO_HEADER_SIZE, rowStride, toUint8Array } from "./binary";
import type { BmpBinaryInput, BmpPaletteColor, DecodeOptions, DecodedBmp } from "./types";

const CORE_HEADER_SIZE = 12;

const BI_RLE8 = 1;
const BI_RLE4 = 2;
const BI_BITFIELDS = 3;
const BI_ALPHABITFIELDS = 6;

type IndexedBitDepth = 1 | 4 | 8;

/** A 400 MB result. Files are untrusted, and an RLE file of 64 bytes can claim any size. */
const DEFAULT_MAX_PIXELS = 100_000_000;

const IS_BIG_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 0;

/** One ABGR pixel as a number whose little-endian bytes are in output order. */
function packPixel(alpha: number, blue: number, green: number, red: number): number {
  return alpha | (blue << 8) | (green << 16) | (red << 24);
}

/** @internal Use `decode`; exported for compatibility. */
class BmpDecoder implements DecodedBmp {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private readonly options: Required<DecodeOptions>;
  private bottomUp = true;
  private paletteEntrySize = 4;
  private externalMaskOffset = 0;

  private maskRed = 0;
  private maskGreen = 0;
  private maskBlue = 0;
  private maskAlpha = 0;

  /** The image as one number per pixel, over the same memory as `data`: one write instead of four. */
  private pixels = new Uint32Array(0);

  fileSize!: number;
  reserved!: number;
  offset!: number;
  headerSize!: number;
  width!: number;
  height!: number;
  planes!: number;
  bitPP!: number;
  compress!: number;
  rawSize!: number;
  hr!: number;
  vr!: number;
  colors!: number;
  importantColors!: number;
  palette?: BmpPaletteColor[];
  data!: Uint8Array;

  constructor(input: BmpBinaryInput, options: DecodeOptions = {}) {
    this.bytes = toUint8Array(input);
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
    this.options = {
      treat16BitAs15BitAlpha: options.treat16BitAs15BitAlpha ?? false,
      toRGBA: options.toRGBA ?? false,
      maxPixels: options.maxPixels ?? DEFAULT_MAX_PIXELS,
    };

    this.parseFileHeader();
    this.parseDibHeader();
    this.parsePalette();
    this.decodePixels();
    // Big-endian machines store the pixel numbers as RGBA already and need the reversal for ABGR.
    if (this.options.toRGBA !== IS_BIG_ENDIAN) {
      this.reverseChannels();
    }
  }

  private ensureReadable(offset: number, size: number, context: string): void {
    if (offset < 0 || size < 0 || offset + size > this.bytes.length) {
      throw new Error(`BMP decode out-of-range while reading ${context}`);
    }
  }

  private readUInt16LE(offset: number): number {
    this.ensureReadable(offset, 2, "uint16");
    return this.view.getUint16(offset, true);
  }

  private readUInt32LE(offset: number): number {
    this.ensureReadable(offset, 4, "uint32");
    return this.view.getUint32(offset, true);
  }

  private readInt32LE(offset: number): number {
    this.ensureReadable(offset, 4, "int32");
    return this.view.getInt32(offset, true);
  }

  private parseFileHeader(): void {
    this.ensureReadable(0, FILE_HEADER_SIZE, "file header");
    if (this.bytes[0] !== 0x42 || this.bytes[1] !== 0x4d) {
      throw new Error("Invalid BMP file signature");
    }

    this.fileSize = this.readUInt32LE(2);
    this.reserved = this.readUInt32LE(6);
    this.offset = this.readUInt32LE(10);

    if (this.offset < FILE_HEADER_SIZE || this.offset > this.bytes.length) {
      throw new Error(`Invalid pixel data offset: ${this.offset}`);
    }
  }

  private parseDibHeader(): void {
    this.headerSize = this.readUInt32LE(FILE_HEADER_SIZE);
    if (this.headerSize < CORE_HEADER_SIZE) {
      throw new Error(`Unsupported DIB header size: ${this.headerSize}`);
    }
    this.ensureReadable(FILE_HEADER_SIZE, this.headerSize, "DIB header");

    if (this.headerSize === CORE_HEADER_SIZE) {
      this.parseCoreHeader();
      return;
    }

    if (this.headerSize < INFO_HEADER_SIZE) {
      throw new Error(`Unsupported DIB header size: ${this.headerSize}`);
    }

    this.parseInfoHeader();
  }

  private parseCoreHeader(): void {
    this.width = this.readUInt16LE(FILE_HEADER_SIZE + 4);
    this.height = this.readUInt16LE(FILE_HEADER_SIZE + 6);
    this.planes = this.readUInt16LE(FILE_HEADER_SIZE + 8);
    this.bitPP = this.readUInt16LE(FILE_HEADER_SIZE + 10);
    this.compress = 0;
    this.rawSize = 0;
    this.hr = 0;
    this.vr = 0;
    this.colors = 0;
    this.importantColors = 0;
    this.bottomUp = true;
    this.paletteEntrySize = 3;
    this.externalMaskOffset = FILE_HEADER_SIZE + this.headerSize;

    this.validateDimensions();
  }

  private parseInfoHeader(): void {
    this.width = this.readInt32LE(FILE_HEADER_SIZE + 4);
    this.height = this.readInt32LE(FILE_HEADER_SIZE + 8);
    this.planes = this.readUInt16LE(FILE_HEADER_SIZE + 12);
    this.bitPP = this.readUInt16LE(FILE_HEADER_SIZE + 14);
    this.compress = this.readUInt32LE(FILE_HEADER_SIZE + 16);
    this.rawSize = this.readUInt32LE(FILE_HEADER_SIZE + 20);
    this.hr = this.readUInt32LE(FILE_HEADER_SIZE + 24);
    this.vr = this.readUInt32LE(FILE_HEADER_SIZE + 28);
    this.colors = this.readUInt32LE(FILE_HEADER_SIZE + 32);
    this.importantColors = this.readUInt32LE(FILE_HEADER_SIZE + 36);
    this.paletteEntrySize = 4;
    this.externalMaskOffset = FILE_HEADER_SIZE + this.headerSize;

    if (this.height < 0) {
      this.height *= -1;
      this.bottomUp = false;
    }

    if (this.width < 0) {
      this.width *= -1;
    }

    this.validateDimensions();
    this.parseBitMasks();

    // Files with other masks, such as RGB565, have no spare bit for alpha.
    if (this.bitPP === 16 && this.options.treat16BitAs15BitAlpha && this.hasRgb555Layout) {
      this.bitPP = 15;
    }
  }

  private validateDimensions(): void {
    if (this.width <= 0 || this.height <= 0) {
      throw new Error(`Invalid BMP dimensions: ${this.width}x${this.height}`);
    }

    const { maxPixels } = this.options;
    if (this.width * this.height > maxPixels) {
      throw new Error(
        `BMP is too large: ${this.width}x${this.height} exceeds maxPixels (${maxPixels})`,
      );
    }
  }

  private get hasBitMasks(): boolean {
    return this.compress === BI_BITFIELDS || this.compress === BI_ALPHABITFIELDS;
  }

  /** RGB555 is also the layout of 16-bit files without masks. */
  private get hasRgb555Layout(): boolean {
    const { maskRed, maskGreen, maskBlue } = this;
    return (
      (maskRed === 0 && maskGreen === 0 && maskBlue === 0) ||
      (maskRed === 0x7c00 && maskGreen === 0x03e0 && maskBlue === 0x001f)
    );
  }

  private parseBitMasks(): void {
    if (!(this.bitPP === 16 || this.bitPP === 32) || !this.hasBitMasks) {
      return;
    }

    const inHeaderMaskStart = FILE_HEADER_SIZE + 40;
    const hasMasksInHeader = this.headerSize >= 52;
    const maskStart = hasMasksInHeader ? inHeaderMaskStart : this.externalMaskOffset;
    const maskCount = this.compress === BI_ALPHABITFIELDS || this.headerSize >= 56 ? 4 : 3;
    this.ensureReadable(maskStart, maskCount * 4, "bit masks");

    this.maskRed = this.readUInt32LE(maskStart);
    this.maskGreen = this.readUInt32LE(maskStart + 4);
    this.maskBlue = this.readUInt32LE(maskStart + 8);
    this.maskAlpha = maskCount >= 4 ? this.readUInt32LE(maskStart + 12) : 0;

    if (!hasMasksInHeader) {
      this.externalMaskOffset += maskCount * 4;
    }
  }

  private parsePalette(): void {
    if (this.bitPP > 8) {
      return;
    }

    const colorCount = this.colors === 0 ? 1 << this.bitPP : this.colors;

    const paletteStart = this.externalMaskOffset;
    const paletteSize = colorCount * this.paletteEntrySize;
    if (paletteStart + paletteSize > this.offset) {
      throw new Error("Palette data overlaps or exceeds pixel data offset");
    }

    this.palette = Array.from({ length: colorCount }, (_, i) => {
      const base = paletteStart + i * this.paletteEntrySize;
      return {
        red: this.view.getUint8(base + 2),
        green: this.view.getUint8(base + 1),
        blue: this.view.getUint8(base),
        quad: this.paletteEntrySize === 4 ? this.view.getUint8(base + 3) : 0,
      };
    });
  }

  /** Pixels in another compression, such as an embedded JPEG, would come out as noise. */
  private validateCompression(): void {
    const { bitPP, compress } = this;
    const isSupported =
      compress === 0 ||
      (compress === BI_RLE8 && bitPP === 8) ||
      (compress === BI_RLE4 && bitPP === 4) ||
      (this.hasBitMasks && (bitPP === 15 || bitPP === 16 || bitPP === 32));
    if (!isSupported) {
      throw new Error(`Unsupported BMP compression ${compress} for ${bitPP} bits per pixel`);
    }
  }

  private decodePixels(): void {
    this.validateCompression();

    switch (this.bitPP) {
      case 1:
        this.decodeIndexed(1);
        return;
      case 4:
        if (this.compress === BI_RLE4) this.decodeRle(4);
        else this.decodeIndexed(4);
        return;
      case 8:
        if (this.compress === BI_RLE8) this.decodeRle(8);
        else this.decodeIndexed(8);
        return;
      case 15:
        this.decode15Bit();
        return;
      case 16:
        this.decodeMasked(16);
        return;
      case 24:
        this.decode24Bit();
        return;
      case 32:
        if (this.hasBitMasks) this.decodeMasked(32);
        else this.decode32Bit();
        return;
      default:
        throw new Error(`Unsupported BMP bit depth: ${this.bitPP}`);
    }
  }

  private allocatePixels(): void {
    this.pixels = new Uint32Array(this.width * this.height);
    this.data = new Uint8Array(this.pixels.buffer);
  }

  /** ABGR and RGBA are each other's byte reversal. */
  private reverseChannels(): void {
    const { pixels } = this;
    for (let i = 0; i < pixels.length; i += 1) {
      const pixel = pixels[i] ?? 0;
      pixels[i] =
        (pixel << 24) | ((pixel & 0xff00) << 8) | ((pixel >>> 8) & 0xff00) | (pixel >>> 24);
    }
  }

  /**
   * Allocates the image and calls `decodeRow` with it, the byte position of each stored row and
   * the index of the first pixel it fills. The last row is checked first: a tiny file that claims
   * gigapixels must fail before the memory for them is taken.
   */
  private forEachRow(
    storedBits: number,
    decodeRow: (pixels: Uint32Array, source: number, target: number) => void,
  ): void {
    const stride = rowStride(this.width, storedBits);
    const lastRow = this.offset + (this.height - 1) * stride;
    this.ensureReadable(lastRow, Math.ceil((this.width * storedBits) / 8), `${this.bitPP}-bit row`);

    this.allocatePixels();

    for (let row = 0; row < this.height; row += 1) {
      const y = this.bottomUp ? this.height - 1 - row : row;
      decodeRow(this.pixels, this.offset + row * stride, y * this.width);
    }
  }

  /** The packed color of every possible index; entries the file lacks are white. */
  private paletteColors(): Uint32Array {
    const colors = new Uint32Array(256).fill(0xffffffff);
    this.palette?.slice(0, 256).forEach(({ red, green, blue }, i) => {
      colors[i] = packPixel(0xff, blue, green, red);
    });
    return colors;
  }

  private decodeIndexed(bits: IndexedBitDepth): void {
    const { view, width } = this;
    const colors = this.paletteColors();

    if (bits === 8) {
      this.forEachRow(bits, (pixels, source, target) => {
        let to = target;
        let from = source;
        for (const end = target + width - (width % 4); to < end; to += 4, from += 4) {
          const packed = view.getInt32(from, true);
          pixels[to] = colors[packed & 0xff] ?? 0;
          pixels[to + 1] = colors[(packed >> 8) & 0xff] ?? 0;
          pixels[to + 2] = colors[(packed >> 16) & 0xff] ?? 0;
          pixels[to + 3] = colors[packed >>> 24] ?? 0;
        }
        for (const end = target + width; to < end; to += 1, from += 1) {
          pixels[to] = colors[view.getUint8(from)] ?? 0;
        }
      });
      return;
    }

    const pixelsPerByte = 8 / bits;
    const mask = (1 << bits) - 1;

    this.forEachRow(bits, (pixels, source, target) => {
      for (let x = 0; x < width; x += 1) {
        const position = x % pixelsPerByte;
        const packed = view.getUint8(source + (x - position) / pixelsPerByte);
        const index = (packed >> (8 - bits * (position + 1))) & mask;
        pixels[target + x] = colors[index] ?? 0;
      }
    });
  }

  private decode15Bit(): void {
    const { view, width } = this;
    const scale = Uint8Array.from({ length: 32 }, (_, value) => (value / 31) * 255);

    this.forEachRow(16, (pixels, source, target) => {
      for (let x = 0; x < width; x += 1) {
        const pixel = view.getUint16(source + x * 2, true);
        pixels[target + x] = packPixel(
          (pixel & 0x8000) === 0 ? 0 : 0xff,
          scale[pixel & 31] ?? 0,
          scale[(pixel >> 5) & 31] ?? 0,
          scale[(pixel >> 10) & 31] ?? 0,
        );
      }
    });
  }

  /**
   * Each byte of a stored pixel adds its own bits to the color, so one small table per byte
   * replaces the work on the masks.
   */
  private decodeMasked(bits: 16 | 32): void {
    const { view, width } = this;
    // 16-bit files without any mask are RGB555; 32-bit files default channel by channel.
    const useRgb555 = bits === 16 && this.hasRgb555Layout;
    const fallback =
      bits === 32 ? [0xff0000, 0xff00, 0xff] : useRgb555 ? [0x7c00, 0x3e0, 0x1f] : [];
    const red = createChannelReader(this.maskRed || (fallback[0] ?? 0), 0);
    const green = createChannelReader(this.maskGreen || (fallback[1] ?? 0), 0);
    const blue = createChannelReader(this.maskBlue || (fallback[2] ?? 0), 0);
    const alpha = createChannelReader(this.maskAlpha, 0xff);

    const [first, second, third, fourth] = [0, 8, 16, 24].map((shift) =>
      Uint32Array.from({ length: 256 }, (_, byte) => {
        const pixel = byte << shift;
        return packPixel(alpha(pixel), blue(pixel), green(pixel), red(pixel));
      }),
    );
    if (!first || !second || !third || !fourth) return;

    if (bits === 16) {
      this.forEachRow(bits, (pixels, source, target) => {
        for (let x = 0; x < width; x += 1) {
          const stored = view.getUint16(source + x * 2, true);
          pixels[target + x] = (first[stored & 0xff] ?? 0) | (second[stored >> 8] ?? 0);
        }
      });
      return;
    }

    this.forEachRow(bits, (pixels, source, target) => {
      for (let x = 0; x < width; x += 1) {
        const stored = view.getUint32(source + x * 4, true);
        pixels[target + x] =
          (first[stored & 0xff] ?? 0) |
          (second[(stored >> 8) & 0xff] ?? 0) |
          (third[(stored >> 16) & 0xff] ?? 0) |
          (fourth[stored >>> 24] ?? 0);
      }
    });
  }

  private decode24Bit(): void {
    const { view, width } = this;
    const widthInBlocks = width - (width % 4);

    this.forEachRow(24, (pixels, source, target) => {
      let from = source;
      let to = target;
      // Four pixels are three 32-bit words, which is much faster than twelve single bytes.
      for (const end = target + widthInBlocks; to < end; to += 4, from += 12) {
        const word1 = view.getUint32(from, true);
        const word2 = view.getUint32(from + 4, true);
        const word3 = view.getUint32(from + 8, true);
        pixels[to] = 0xff | (word1 << 8);
        pixels[to + 1] = 0xff | ((word1 >>> 24) << 8) | (word2 << 16);
        pixels[to + 2] = 0xff | ((word2 >>> 16) << 8) | (word3 << 24);
        pixels[to + 3] = 0xff | (word3 & 0xffffff00);
      }
      for (const end = target + width; to < end; to += 1, from += 3) {
        pixels[to] = 0xff | (view.getUint16(from, true) << 8) | (view.getUint8(from + 2) << 24);
      }
    });
  }

  private decode32Bit(): void {
    const { view, width } = this;

    this.forEachRow(32, (pixels, source, target) => {
      let from = source;
      let to = target;
      // Stored as BGRA: moving alpha to the front gives ABGR. Four pixels a turn are faster.
      for (const end = target + width - (width % 4); to < end; to += 4, from += 16) {
        const stored1 = view.getInt32(from, true);
        const stored2 = view.getInt32(from + 4, true);
        const stored3 = view.getInt32(from + 8, true);
        const stored4 = view.getInt32(from + 12, true);
        pixels[to] = (stored1 << 8) | (stored1 >>> 24);
        pixels[to + 1] = (stored2 << 8) | (stored2 >>> 24);
        pixels[to + 2] = (stored3 << 8) | (stored3 >>> 24);
        pixels[to + 3] = (stored4 << 8) | (stored4 >>> 24);
      }
      for (const end = target + width; to < end; to += 1, from += 4) {
        const stored = view.getInt32(from, true);
        pixels[to] = (stored << 8) | (stored >>> 24);
      }
    });
  }

  /**
   * RLE4 and RLE8 share one command stream; they differ only in how many indices a byte holds.
   * Pixels the stream never writes stay white, pixels outside the image are dropped.
   */
  private decodeRle(bits: 4 | 8): void {
    const { bytes, width, height } = this;
    const colors = this.paletteColors();
    const rowStep = this.bottomUp ? -1 : 1;
    let position = this.offset;
    let x = 0;
    let y = this.bottomUp ? height - 1 : 0;

    this.allocatePixels();
    const { pixels } = this;
    pixels.fill(0xffffffff);

    while (position < bytes.length) {
      this.ensureReadable(position, 2, "RLE command");
      const count = bytes[position] ?? 0;
      const value = bytes[position + 1] ?? 0;
      position += 2;

      const start = y * width + x;
      // Pixels to the right of the image are not drawn. Rows above or below it need no check:
      // their positions are outside `pixels`, where a write does nothing.
      const room = width - x;

      if (count > 0) {
        // A run: one color, or two in turn for RLE4.
        const even = colors[bits === 8 ? value : value >> 4] ?? 0;
        const odd = colors[bits === 8 ? value : value & 0x0f] ?? 0;
        const drawn = Math.min(count, room);
        let i = 1;
        for (; i < drawn; i += 2) {
          pixels[start + i - 1] = even;
          pixels[start + i] = odd;
        }
        if (i === drawn) pixels[start + i - 1] = even;
        x += count;
      } else if (value === 0) {
        // End of line.
        x = 0;
        y += rowStep;
      } else if (value === 1) {
        // End of bitmap.
        return;
      } else if (value === 2) {
        // Delta: move without drawing.
        this.ensureReadable(position, 2, "RLE delta");
        x += bytes[position] ?? 0;
        y += rowStep * (bytes[position + 1] ?? 0);
        position += 2;
      } else {
        // Literal block of `value` indices, padded to an even number of bytes.
        const size = Math.ceil((value * bits) / 8);
        this.ensureReadable(position, size, "RLE literal block");
        const drawn = Math.min(value, room);
        for (let i = 0; i < drawn; i += 1) {
          const packed = bytes[position + (bits === 8 ? i : i >> 1)] ?? 0;
          const index = bits === 8 ? packed : i % 2 === 0 ? packed >> 4 : packed & 0x0f;
          pixels[start + i] = colors[index] ?? 0;
        }
        x += value;
        position += size + (size % 2);
      }
    }
  }

  getData(): Uint8Array {
    return this.data;
  }
}

/** Decode a BMP file to ABGR pixels, or to RGBA with `toRGBA`. Throws on malformed files. */
export function decode(bmpData: BmpBinaryInput, options?: DecodeOptions): DecodedBmp {
  return new BmpDecoder(bmpData, options);
}

export { BmpDecoder };
