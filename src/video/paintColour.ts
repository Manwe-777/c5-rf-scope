// SPDX-License-Identifier: GPL-3.0-or-later
import type { Chroma } from './spreadChroma'

/**
 * Writes RGBA from luminance (0-255) and, when given, U/V values (same scale) spread across `segments` per row.
 * U = 0.493 (B - Y) and V = 0.877 (R - Y), both multiplied by `gain`; the colour is stretched across the line between segment centres.
 */
export function paintColour(rgba: Uint8ClampedArray, luma: Float32Array, width: number, rows: number, chroma: Chroma | null, segments: number, gain = 1): void {
  for (let row = 0, o = 0; row < rows; row++) {
    for (let x = 0; x < width; x++, o += 4) {
      const y = luma[row * width + x]
      let u = 0
      let v = 0
      if (chroma) {
        const position = Math.min(Math.max(((x + 0.5) / width) * segments - 0.5, 0), segments - 1)
        const left = Math.floor(position)
        const right = Math.min(left + 1, segments - 1)
        const mix = position - left
        const base = row * segments
        u = (chroma.u[base + left] * (1 - mix) + chroma.u[base + right] * mix) * gain
        v = (chroma.v[base + left] * (1 - mix) + chroma.v[base + right] * mix) * gain
      }
      const blue = y + u / 0.493
      const red = y + v / 0.877
      rgba[o] = red
      rgba[o + 1] = (y - 0.299 * red - 0.114 * blue) / 0.587
      rgba[o + 2] = blue
      rgba[o + 3] = 255
    }
  }
}
