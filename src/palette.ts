import type { BmpPaletteColor } from "./types";

/** Bounds the work for photos; similar colors are counted together until they fit. */
const MAX_COUNTED_COLORS = 1 << 15;

/** Colors that share a palette entry; the sums give their average. */
interface ColorCount {
  pixels: number;
  red: number;
  green: number;
  blue: number;
}

type Channel = "red" | "green" | "blue";
const CHANNELS: readonly Channel[] = ["red", "green", "blue"];

interface ColorGroup {
  colors: ColorCount[];
  splitChannel: Channel;
  splitAt: number;
  /** Squared error that a split along `splitChannel` can reduce; 0 if all colors are equal. */
  error: number;
}

/**
 * Counts colors without their lowest `dropBits` bits per channel. Returns `undefined` for more
 * than `MAX_COUNTED_COLORS`.
 */
function countColors(
  pixels: DataView,
  pixelCount: number,
  dropBits: number,
): ColorCount[] | undefined {
  const kept = (0xff << dropBits) & 0xff;
  const mask = (kept << 24) | (kept << 16) | (kept << 8);
  const counts = new Map<number, ColorCount>();

  for (let i = 0; i < pixelCount; i += 1) {
    const pixel = pixels.getUint32(i * 4, true);
    const key = pixel & mask;
    let count = counts.get(key);
    if (count === undefined) {
      if (counts.size === MAX_COUNTED_COLORS) {
        return undefined;
      }
      count = { pixels: 0, red: 0, green: 0, blue: 0 };
      counts.set(key, count);
    }
    count.pixels += 1;
    count.red += pixel >>> 24;
    count.green += (pixel >>> 16) & 0xff;
    count.blue += (pixel >>> 8) & 0xff;
  }

  return [...counts.values()];
}

function createGroup(colors: ColorCount[]): ColorGroup {
  const group: ColorGroup = { colors, splitChannel: "red", splitAt: 0, error: 0 };

  for (const channel of CHANNELS) {
    let pixels = 0;
    let sum = 0;
    let squares = 0;
    for (const color of colors) {
      pixels += color.pixels;
      sum += color[channel];
      squares += (color[channel] * color[channel]) / color.pixels;
    }
    const error = squares - (sum * sum) / pixels;
    if (error > group.error) {
      group.splitChannel = channel;
      group.splitAt = sum / pixels;
      group.error = error;
    }
  }

  return group;
}

function averageColor(colors: ColorCount[]): BmpPaletteColor {
  const total = { pixels: 0, red: 0, green: 0, blue: 0 };
  for (const color of colors) {
    total.pixels += color.pixels;
    total.red += color.red;
    total.green += color.green;
    total.blue += color.blue;
  }
  return {
    red: Math.round(total.red / total.pixels),
    green: Math.round(total.green / total.pixels),
    blue: Math.round(total.blue / total.pixels),
    quad: 0,
  };
}

/**
 * Finds up to `size` colors for ABGR pixels. Images with no more colors than that keep all of them;
 * otherwise the group of colors with the largest error is split until there are `size` groups.
 */
export function createPalette(
  pixels: DataView,
  pixelCount: number,
  size: number,
): BmpPaletteColor[] {
  let colors: ColorCount[] | undefined;
  for (let dropBits = 0; colors === undefined; dropBits += 1) {
    colors = countColors(pixels, pixelCount, dropBits);
  }

  if (colors.length <= size) {
    return colors.map((color) => averageColor([color]));
  }

  const groups = [createGroup(colors)];
  while (groups.length < size) {
    const worst = groups.reduce((a, b) => (b.error > a.error ? b : a));
    const { splitChannel, splitAt } = worst;
    const isBelow = (color: ColorCount) => color[splitChannel] / color.pixels < splitAt;
    const below = worst.colors.filter(isBelow);
    const above = worst.colors.filter((color) => !isBelow(color));
    if (below.length === 0 || above.length === 0) {
      break;
    }
    groups[groups.indexOf(worst)] = createGroup(below);
    groups.push(createGroup(above));
  }

  return groups.map((group) => averageColor(group.colors));
}
