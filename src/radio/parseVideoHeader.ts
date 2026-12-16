// SPDX-License-Identifier: GPL-3.0-or-later
import type { VideoPacket } from './types'

export const VIDEO_RECORD_HEADER = 8
// The board sends at most 24 records a frame; a larger size is a damaged header.
const MAX_PAYLOAD = 8192
const KINDS = { VFL: 'luma', VFP: 'packed', VFC: 'colour' } as const
const FIELDS = { luma: 10, packed: 11, colour: 8 }

export interface VideoHeader extends Omit<VideoPacket, 'payload'> {
  crc: number
  /** Payload bytes that follow the header line. */
  size: number
}

const whole = (text: string | undefined) => (text !== undefined && /^-?\d+$/.test(text) ? Number(text) : NaN)

// "VFL seq t_us nlines px gap crc tip_khz blank_khz st", "VFP seq t_us nlines record gap crc tip_khz blank_khz st px"
// or "VFC seq t_us n width every crc step"; the CRC is hex.
export function parseVideoHeader(line: string): VideoHeader | null {
  const fields = line.split(' ')
  const kind = KINDS[fields[0] as keyof typeof KINDS]
  if (!kind || fields.length !== FIELDS[kind] || !/^[0-9a-f]{8}$/i.test(fields[6])) return null
  const seq = whole(fields[1])
  const count = whole(fields[3])
  const size4 = whole(fields[4])
  const [tipKhz, blankKhz, state] = kind === 'colour' ? [0, 0, 0] : [whole(fields[7]), whole(fields[8]), whole(fields[9])]
  const width = kind === 'packed' ? whole(fields[10]) : size4
  const record = kind === 'packed' ? size4 : VIDEO_RECORD_HEADER + size4
  const numbers = [seq, count, width, record, tipKhz, blankKhz, state]
  if (numbers.some(Number.isNaN) || count < 0 || width < 1 || width > 512 || record < 3 || record > 520) return null
  const size = count * record
  if (size > MAX_PAYLOAD) return null
  return { kind, seq, count, width, record, state, tipKhz, blankKhz, crc: parseInt(fields[6], 16), size }
}
