// SPDX-License-Identifier: GPL-3.0-or-later
import { BAND_GAP_HIGH, BAND_GAP_LOW, HIGH_HZ, LOW_HZ } from './constants'
import { clamp } from './clamp'

// Snaps to the 100 kHz grid and out of the gap between the two supported bands.
export function tuneFrequency(hz: number): number {
  let value = clamp(hz, LOW_HZ, HIGH_HZ)
  if (value > BAND_GAP_LOW && value < BAND_GAP_HIGH) value = value < 3_760_000_000 ? BAND_GAP_LOW : BAND_GAP_HIGH
  return Math.floor((value + 50_000) / 100_000) * 100_000
}
