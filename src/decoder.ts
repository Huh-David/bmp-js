import { createChannelReader } from "./bitfields";
import { FILE_HEADER_SIZE, INFO_HEADER_SIZE, rowStride, toUint8Array } from "./binary";
import type { BmpBinaryInput, BmpPaletteColor, DecodeOptions, DecodedBmp } from "./types";

const CORE_HEADER_SIZE = 12;

const BI_RLE8 = 1;
const BI_RLE4 = 2;
const BI_BITFIELDS = 3;
const BI_ALPHABITFIELDS = 6;

type IndexedBitDepth = 1 | 4 | 8;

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
    };

    this.parseFileHeader();
    this.parseDibHeader();
    this.parsePalette();
    this.decodePixels();
    if (this.options.toRGBA) {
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

    if (this.bitPP === 16 && this.options.treat16BitAs15BitAlpha) {
      this.bitPP = 15;
    }

    this.validateDimensions();
    this.parseBitMasks();
  }

  private validateDimensions(): void {
    if (this.width <= 0 || this.height <= 0) {
      throw new Error(`Invalid BMP dimensions: ${this.width}x${this.height}`);
    }
  }

  private get hasBitMasks(): boolean {
    return this.compress === BI_BITFIELDS || this.compress === BI_ALPHABITFIELDS;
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

  private decodePixels(): void {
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
        this.decode16Bit();
        return;
      case 24:
        this.decode24Bit();
        return;
      case 32:
        if (this.hasBitMasks) this.decode32BitMasked();
        else this.decode32Bit();
        return;
      default:
        throw new Error(`Unsupported BMP bit depth: ${this.bitPP}`);
    }
  }

  /** ABGR and RGBA are each other's byte reversal. */
  private reverseChannels(): void {
    const view = new DataView(this.data.buffer);
    for (let i = 0; i < this.data.length; i += 4) {
      view.setUint32(i, view.getUint32(i, false), true);
    }
  }

  /**
   * Allocates the image and calls `decodeRow` with the start of each stored row and of the image
   * row it belongs to. The last row is checked first: a tiny file that claims gigapixels must fail
   * before the memory for them is taken.
   */
  private forEachRow(
    storedBits: number,
    decodeRow: (source: number, target: number) => void,
  ): void {
    const stride = rowStride(this.width, storedBits);
    const lastRow = this.offset + (this.height - 1) * stride;
    this.ensureReadable(lastRow, Math.ceil((this.width * storedBits) / 8), `${this.bitPP}-bit row`);

    this.data = new Uint8Array(this.width * this.height * 4);

    for (let row = 0; row < this.height; row += 1) {
      const y = this.bottomUp ? this.height - 1 - row : row;
      decodeRow(this.offset + row * stride, y * this.width * 4);
    }
  }

  private setPixel(target: number, alpha: number, blue: number, green: number, red: number): void {
    this.data[target] = alpha;
    this.data[target + 1] = blue;
    this.data[target + 2] = green;
    this.data[target + 3] = red;
  }

  /** The palette as ABGR bytes for every possible index; entries the file lacks are white. */
  private paletteBytes(): Uint8Array {
    const bytes = new Uint8Array(256 * 4).fill(0xff);
    this.palette?.slice(0, 256).forEach(({ red, green, blue }, i) => {
      bytes.set([blue, green, red], i * 4 + 1);
    });
    return bytes;
  }

  private setPaletteColor(target: number, colors: Uint8Array, index: number): void {
    const color = index * 4;
    this.data[target] = 0xff;
    this.data[target + 1] = colors[color + 1] ?? 0;
    this.data[target + 2] = colors[color + 2] ?? 0;
    this.data[target + 3] = colors[color + 3] ?? 0;
  }

  private decodeIndexed(bits: IndexedBitDepth): void {
    const { bytes, width } = this;
    const colors = this.paletteBytes();
    const pixelsPerByte = 8 / bits;
    const mask = (1 << bits) - 1;

    this.forEachRow(bits, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const position = x % pixelsPerByte;
        const packed = bytes[source + (x - position) / pixelsPerByte] ?? 0;
        const index = (packed >> (8 - bits * (position + 1))) & mask;
        this.setPaletteColor(target + x * 4, colors, index);
      }
    });
  }

  private decode15Bit(): void {
    const { view, width } = this;
    const scale = Uint8Array.from({ length: 32 }, (_, value) => (value / 31) * 255);

    this.forEachRow(16, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const pixel = view.getUint16(source + x * 2, true);
        this.setPixel(
          target + x * 4,
          (pixel & 0x8000) === 0 ? 0 : 0xff,
          scale[pixel & 31] ?? 0,
          scale[(pixel >> 5) & 31] ?? 0,
          scale[(pixel >> 10) & 31] ?? 0,
        );
      }
    });
  }

  private decode16Bit(): void {
    const { view, width } = this;
    const useRgb555 = this.maskRed === 0 && this.maskGreen === 0 && this.maskBlue === 0;
    const red = createChannelReader(useRgb555 ? 0x7c00 : this.maskRed, 0);
    const green = createChannelReader(useRgb555 ? 0x03e0 : this.maskGreen, 0);
    const blue = createChannelReader(useRgb555 ? 0x001f : this.maskBlue, 0);
    const alpha = createChannelReader(this.maskAlpha, 0xff);

    this.forEachRow(16, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const pixel = view.getUint16(source + x * 2, true);
        this.setPixel(target + x * 4, alpha(pixel), blue(pixel), green(pixel), red(pixel));
      }
    });
  }

  private decode24Bit(): void {
    const { bytes, width } = this;

    this.forEachRow(24, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const from = source + x * 3;
        this.setPixel(
          target + x * 4,
          0xff,
          bytes[from] ?? 0,
          bytes[from + 1] ?? 0,
          bytes[from + 2] ?? 0,
        );
      }
    });
  }

  private decode32Bit(): void {
    const { bytes, width } = this;

    this.forEachRow(32, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const from = source + x * 4;
        this.setPixel(
          target + x * 4,
          bytes[from + 3] ?? 0,
          bytes[from] ?? 0,
          bytes[from + 1] ?? 0,
          bytes[from + 2] ?? 0,
        );
      }
    });
  }

  private decode32BitMasked(): void {
    const { view, width } = this;
    const red = createChannelReader(this.maskRed || 0x00ff0000, 0);
    const green = createChannelReader(this.maskGreen || 0x0000ff00, 0);
    const blue = createChannelReader(this.maskBlue || 0x000000ff, 0);
    const alpha = createChannelReader(this.maskAlpha, 0xff);

    this.forEachRow(32, (source, target) => {
      for (let x = 0; x < width; x += 1) {
        const pixel = view.getUint32(source + x * 4, true);
        this.setPixel(target + x * 4, alpha(pixel), blue(pixel), green(pixel), red(pixel));
      }
    });
  }

  /**
   * RLE4 and RLE8 share one command stream; they differ only in how many indices a byte holds.
   * Pixels the stream never writes stay white, pixels outside the image are dropped.
   */
  private decodeRle(bits: 4 | 8): void {
    const { width, height } = this;
    const colors = this.paletteBytes();
    const rowStep = this.bottomUp ? -1 : 1;
    let position = this.offset;
    let x = 0;
    let y = this.bottomUp ? height - 1 : 0;

    this.data = new Uint8Array(width * height * 4).fill(0xff);

    const next = (): number => {
      this.ensureReadable(position, 1, "uint8");
      const value = this.view.getUint8(position);
      position += 1;
      return value;
    };
    const paint = (packed: number, pixelInRun: number): void => {
      if (x < width && y >= 0 && y < height) {
        const index = bits === 8 ? packed : pixelInRun % 2 === 0 ? packed >> 4 : packed & 0x0f;
        this.setPaletteColor((y * width + x) * 4, colors, index);
      }
      x += 1;
    };

    while (position < this.bytes.length) {
      const count = next();
      const value = next();

      if (count > 0) {
        for (let i = 0; i < count; i += 1) paint(value, i);
      } else if (value === 0) {
        // End of line.
        x = 0;
        y += rowStep;
      } else if (value === 1) {
        // End of bitmap.
        return;
      } else if (value === 2) {
        // Delta: move without painting.
        x += next();
        y += rowStep * next();
      } else {
        // Literal block of `value` indices, padded to an even number of bytes.
        const start = position;
        let packed = 0;
        for (let i = 0; i < value; i += 1) {
          if (bits === 8 || i % 2 === 0) packed = next();
          paint(packed, i);
        }
        position += (position - start) % 2;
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
