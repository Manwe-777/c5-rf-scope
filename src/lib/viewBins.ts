// SPDX-License-Identifier: GPL-3.0-or-later
import { isSweep } from './isSweep'
import { rateFor } from './rateFor'
import { SWEEP_BINS } from './constants'

// First displayed FFT bin and bin count for a fixed view; a sweep always shows all its cells.
export function viewBins(fft: number, spanHz: number): [number, number] {
  if (isSweep(spanHz)) return [0, SWEEP_BINS]
  const rate = rateFor(spanHz)
  const bin = (x: number) => Math.min(Math.max(Math.trunc(fft * 0.5 + (x / 1024 - 0.5) * fft * spanHz / rate), 0), fft - 1)
  const first = bin(0)
  return [first, Math.max(bin(1023) + 1, bin(1024)) - first]
}
