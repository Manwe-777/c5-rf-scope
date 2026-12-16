// SPDX-License-Identifier: GPL-3.0-or-later

// Peak white sits 100 units above blanking where the sync tip sits 40 below it.
const WHITE_OVER_SYNC = 100 / 40

/** Middle of the transmitter's frequency swing (sync tip to peak white) relative to the receiver, in kHz. */
export function videoCentreKhz(tipKhz: number, blankKhz: number): number {
  const whiteKhz = blankKhz + (blankKhz - tipKhz) * WHITE_OVER_SYNC
  return (tipKhz + whiteKhz) / 2
}
