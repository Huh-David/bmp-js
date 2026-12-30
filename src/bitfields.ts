/** Extracts one color channel from a pixel value and scales it to 0..255. */
export type ChannelReader = (pixel: number) => number;

/**
 * Turns a BMP channel mask into a reader, so that the position of the mask is worked out once per
 * image instead of once per pixel. An empty mask reads as `emptyValue`.
 */
export function createChannelReader(mask: number, emptyValue: number): ChannelReader {
  if (mask === 0) {
    return () => emptyValue;
  }

  let shift = 0;
  while (((mask >>> shift) & 1) === 0) {
    shift += 1;
  }

  let bits = 0;
  while (shift + bits < 32 && ((mask >>> (shift + bits)) & 1) === 1) {
    bits += 1;
  }

  if (bits >= 8) {
    const surplus = shift + bits - 8;
    return (pixel) => ((pixel & mask) >>> surplus) & 0xff;
  }

  const missing = 8 - bits;
  return (pixel) => (((pixel & mask) >>> shift) << missing) & 0xff;
}
