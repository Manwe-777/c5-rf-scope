// SPDX-License-Identifier: GPL-3.0-or-later
import { isSweep } from './isSweep'
import { tuneFrequency } from './tuneFrequency'

// Keeps a sweep inside one band on whole MHz; a fixed view just snaps to 100 kHz.
export function normalizeBand(center: number, span: number): [number, number] {
  if (!isSweep(span)) return [tuneFrequency(center), span]
  const low = center < 3_000_000_000
  const width = low && span > 600_000_000 ? 600_000_000 : span
  const [lo, hi] = low ? [2_130_000_000, 2_730_000_000] : [4_790_000_000, 5_990_000_000]
  const snapped = Math.floor((center + 500_000) / 1_000_000) * 1_000_000
  return [Math.min(Math.max(snapped, lo + width / 2), hi - width / 2), width]
}
