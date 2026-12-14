// SPDX-License-Identifier: GPL-3.0-or-later
// A wire byte is 2x dBFS offset by 120: dBFS = byte / 2 - 120.
export function dbFromByte(byte: number): number {
  return byte / 2 - 120
}
