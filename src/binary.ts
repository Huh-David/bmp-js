export const FILE_HEADER_SIZE = 14;
export const INFO_HEADER_SIZE = 40;

/**
 * `ArrayBuffer.isView` works across realms, `instanceof ArrayBuffer` does not: jsdom, iframes and
 * worker messages hand over buffers of another realm.
 */
export function toUint8Array(input: ArrayBufferLike | ArrayBufferView): Uint8Array {
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }

  return new Uint8Array(input);
}

/** Bytes per stored pixel row; rows are padded to four bytes. */
export function rowStride(width: number, bitPP: number): number {
  return Math.floor((bitPP * width + 31) / 32) * 4;
}
