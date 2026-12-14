// SPDX-License-Identifier: GPL-3.0-or-later

/** Round tick values between low and high, spaced 1, 2 or 5 times a power of ten. */
export function niceTicks(low: number, high: number, target: number): number[] {
  const rough = (high - low) / Math.max(1, target)
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough
  const ticks: number[] = []
  for (let v = Math.ceil(low / step) * step; v <= high + step * 1e-9; v += step) ticks.push(Math.round(v / step) * step)
  return ticks
}
