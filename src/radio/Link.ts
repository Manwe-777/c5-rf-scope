// SPDX-License-Identifier: GPL-3.0-or-later
export const BAUD_DEFAULT = 2_000_000
export const BAUD_TARGET = 1_000_000 // CH340 links corrupt data at 2 Mbaud

export interface Link {
  baud: number
  dead: boolean
  open(): Promise<void>
  read(): Promise<Uint8Array | null>
  write(data: Uint8Array): Promise<void>
  setBaud(baud: number): Promise<void>
  close(): Promise<void>
}
