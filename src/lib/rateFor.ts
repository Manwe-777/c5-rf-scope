// SPDX-License-Identifier: GPL-3.0-or-later
import { FIXED_SPANS } from './fixedSpans'

export function rateFor(spanHz: number): number {
  return FIXED_SPANS[spanHz]?.[0] ?? 80_000_000
}
