// SPDX-License-Identifier: GPL-3.0-or-later
// Fixed views: span to [ADC rate in Hz, filter MHz, firmware rate code].
export const FIXED_SPANS: Record<number, readonly [number, number, number]> = {
  1_000_000: [2_000_000, 11, 6],
  5_000_000: [8_000_000, 11, 7],
  10_000_000: [16_000_000, 11, 8],
  20_000_000: [26_666_667, 20, 9],
  40_000_000: [80_000_000, 40, 0],
}
