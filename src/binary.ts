export const FILE_HEADER_SIZE = 14;
export const INFO_HEADER_SIZE = 40;

/** `instanceof ArrayBuffer` misses buffers of another realm, which jsdom and iframes hand over. */
function isArrayBuffer(input: ArrayBufferLike | ArrayBufferView): input is ArrayBufferLike {
  const tag = Object.prototype.toString.call(input);
  return tag === "[object ArrayBuffer]" || tag === "[object SharedArrayBuffer]";
}

export function toUint8Array(input: ArrayBufferLike | ArrayBufferView): Uint8Array {
  if (isArrayBuffer(input)) {
    return new Uint8Array(input);
  }

  return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
}

/** Bytes per stored pixel row; rows are padded to four bytes. */
export function rowStride(width: number, bitPP: number): number {
  return Math.floor((bitPP * width + 31) / 32) * 4;
}
