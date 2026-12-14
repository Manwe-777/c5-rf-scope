// SPDX-License-Identifier: GPL-3.0-or-later

/** Frequency in Hz under a horizontal position given as a 0..1 fraction of the plot width. */
export function frequencyAt(fraction: number, center: number, span: number): number {
  return center + (fraction - 0.5) * span
}
