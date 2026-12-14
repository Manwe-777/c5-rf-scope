// SPDX-License-Identifier: GPL-3.0-or-later
// Maps row bytes onto `width` pixel columns, keeping the strongest bin under each column.
export function decimateRow(row: Uint8Array, width: number, out: Uint8Array = new Uint8Array(width)): Uint8Array {
  const n = row.length
  for (let x = 0; x < width; x++) {
    const start = Math.floor((x * n) / width)
    const end = Math.max(start + 1, Math.floor(((x + 1) * n) / width))
    let max = 0
    for (let i = start; i < end && i < n; i++) if (row[i] > max) max = row[i]
    out[x] = max
  }
  return out
}
