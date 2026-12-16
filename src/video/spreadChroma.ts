// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_COLOUR_BLUR_ROWS } from '../lib/constants'

export interface Chroma {
  u: Float32Array
  v: Float32Array
}

let filled: Chroma = { u: new Float32Array(0), v: new Float32Array(0) }
let blurred: Chroma = { u: new Float32Array(0), v: new Float32Array(0) }

/** Fills the rows between two coloured rows by going from one to the other, and repeats the outermost rows outward. */
function fill(source: Float32Array, at: Float64Array, rows: number, segments: number, since: number, out: Float32Array): boolean {
  let previous = -1
  for (let row = 0; row <= rows; row++) {
    if (row < rows && !(at[row] >= since)) continue
    if (row < rows) out.set(source.subarray(row * segments, (row + 1) * segments), row * segments)
    for (let gap = previous + 1; gap < row && (previous >= 0 || row < rows); gap++) {
      const mix = previous < 0 ? 1 : row === rows ? 0 : (gap - previous) / (row - previous)
      const from = Math.max(previous, 0) * segments
      const to = Math.min(row, rows - 1) * segments
      for (let s = 0; s < segments; s++) {
        const a = previous < 0 ? source[to + s] : source[from + s]
        const b = row === rows ? a : source[to + s]
        out[gap * segments + s] = a + (b - a) * mix
      }
    }
    if (row < rows) previous = row
  }
  return previous >= 0
}

/** Averages each column over a few rows: neighbouring lines' hue errors cancel, as in a PAL set's delay line. */
function blur(source: Float32Array, rows: number, segments: number, out: Float32Array): void {
  const before = VIDEO_COLOUR_BLUR_ROWS >> 1
  const after = VIDEO_COLOUR_BLUR_ROWS - 1 - before
  for (let s = 0; s < segments; s++) {
    for (let row = 0; row < rows; row++) {
      let sum = 0
      for (let k = row - before; k <= row + after; k++) sum += source[Math.min(Math.max(k, 0), rows - 1) * segments + s]
      out[row * segments + s] = sum / VIDEO_COLOUR_BLUR_ROWS
    }
  }
}

/**
 * Colour for every row from the rows that received some at or after `since`. Returns null when no row has any.
 * The result is reused between calls.
 */
export function spreadChroma(u: Float32Array, v: Float32Array, at: Float64Array, rows: number, segments: number, since: number): Chroma | null {
  if (filled.u.length !== u.length) {
    filled = { u: new Float32Array(u.length), v: new Float32Array(u.length) }
    blurred = { u: new Float32Array(u.length), v: new Float32Array(u.length) }
  }
  if (!fill(u, at, rows, segments, since, filled.u)) return null
  fill(v, at, rows, segments, since, filled.v)
  blur(filled.u, rows, segments, blurred.u)
  blur(filled.v, rows, segments, blurred.v)
  return blurred
}
