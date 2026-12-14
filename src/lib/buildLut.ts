// SPDX-License-Identifier: GPL-3.0-or-later
import { dbFromByte } from './dbFromByte'
import { paletteColor } from './paletteColor'

/** One colour per possible wire byte for the current level window and palette. */
export function buildLut(floor: number, range: number, palette: number): Uint32Array<ArrayBuffer> {
  const lut = new Uint32Array(256)
  for (let i = 0; i < 256; i++) lut[i] = paletteColor((dbFromByte(i) - floor) / range, palette)
  return lut
}
