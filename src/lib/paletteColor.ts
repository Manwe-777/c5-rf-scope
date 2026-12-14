// SPDX-License-Identifier: GPL-3.0-or-later
import { clamp } from './clamp'
import { PALETTES } from './palettes'

/** Colour for a 0..1 level as little-endian ABGR, ready for a Uint32Array over ImageData. */
export function paletteColor(level: number, palette: number): number {
  const { stops } = PALETTES[palette] ?? PALETTES[0]
  const position = clamp(level, 0, 1) * (stops.length - 1)
  const a = Math.min(stops.length - 2, Math.floor(position))
  const t = position - a
  const channel = (i: number) => Math.round(stops[a][i] + t * (stops[a + 1][i] - stops[a][i]))
  return (0xff000000 | (channel(2) << 16) | (channel(1) << 8) | channel(0)) >>> 0
}
