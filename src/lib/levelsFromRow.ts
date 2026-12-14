// SPDX-License-Identifier: GPL-3.0-or-later
import { clamp } from './clamp'
import { dbFromByte } from './dbFromByte'

// Fits the level window to a row: floor just below the 10th percentile, top just above the strongest bin.
export function levelsFromRow(row: Uint8Array): { floor: number; range: number } {
  const hist = new Uint32Array(256)
  let max = 0
  for (const v of row) {
    hist[v]++
    if (v > max) max = v
  }
  const target = Math.floor(row.length / 10)
  let acc = 0
  let p10 = 0
  for (let v = 0; v < 256; v++) {
    acc += hist[v]
    if (acc > target) {
      p10 = v
      break
    }
  }
  const floor = Math.trunc(clamp(dbFromByte(p10) - 6, -115, -20))
  const range = Math.trunc(clamp(dbFromByte(max) + 4 - floor, 20, 100))
  return { floor, range }
}
