// SPDX-License-Identifier: GPL-3.0-or-later

const ACTIVE = {
  pal: { first: [23, 310], second: [336, 623] },
  ntsc: { first: [22, 261], second: [285, 524] },
} as const

/** Picture row (0 at the top, both fields interleaved) of an ITU line number, or -1 outside the active picture. */
export function rowOfLine(line: number, ntsc: boolean): number {
  const { first, second } = ntsc ? ACTIVE.ntsc : ACTIVE.pal
  if (line >= first[0] && line <= first[1]) return 2 * (line - first[0])
  if (line >= second[0] && line <= second[1]) return 2 * (line - second[0]) + 1
  return -1
}
