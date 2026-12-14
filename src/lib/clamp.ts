// SPDX-License-Identifier: GPL-3.0-or-later
export function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high)
}
