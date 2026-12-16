// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_PACKED_BLACK, VIDEO_PACKED_STEP } from '../lib/constants'

const scratch = new Uint8Array(512)

/** Composite levels of a packed line: four bits a point, low half of each byte first. The result is reused between calls. */
export function unpackLevels(payload: Uint8Array, at: number, width: number): Uint8Array {
  for (let x = 0; x < width; x++) {
    const four = (payload[at + (x >> 1)] >> (x & 1 ? 4 : 0)) & 15
    scratch[x] = VIDEO_PACKED_BLACK + four * VIDEO_PACKED_STEP
  }
  return scratch.subarray(0, width)
}
