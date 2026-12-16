// SPDX-License-Identifier: GPL-3.0-or-later
import { clamp } from './clamp'

const BLANKING = 64
const WHITE = 213

/** Display grey (0-255) of a composite level from the board: 0 sync tip, 64 blanking (black), 213 white. */
export function greyOfLevel(level: number): number {
  return Math.round(clamp(((level - BLANKING) * 255) / (WHITE - BLANKING), 0, 255))
}
