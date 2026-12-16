// SPDX-License-Identifier: GPL-3.0-or-later
import type { VideoPacket } from './types'

export const VIDEO_RECORD_HEADER = 8
// The board sends at most 24 records a frame; a larger size is a damaged header.
const MAX_PAYLOAD = 8192

export interface VideoHeader extends Omit<VideoPacket, 'payload'> {
  crc: number
  /** Payload bytes that follow the header line. */
  size: number
}

const whole = (text: string | undefined) => (text !== undefined && /^-?\d+$/.test(text) ? Number(text) : NaN)

// "VFL seq t_us nlines px gap crc tip_khz blank_khz st" or "VFC seq t_us n width every crc step"; the CRC is hex.
export function parseVideoHeader(line: string): VideoHeader | null {
  const fields = line.split(' ')
  const kind = fields[0] === 'VFL' ? 'luma' : fields[0] === 'VFC' ? 'colour' : null
  if (!kind || fields.length !== (kind === 'luma' ? 10 : 8) || !/^[0-9a-f]{8}$/i.test(fields[6])) return null
  const seq = whole(fields[1])
  const count = whole(fields[3])
  const width = whole(fields[4])
  const luma = kind === 'luma'
  const [tipKhz, blankKhz, state] = luma ? [whole(fields[7]), whole(fields[8]), whole(fields[9])] : [0, 0, 0]
  const numbers = [seq, count, width, tipKhz, blankKhz, state]
  if (numbers.some(Number.isNaN) || count < 0 || width < 1 || width > 512) return null
  const size = count * (VIDEO_RECORD_HEADER + width)
  if (size > MAX_PAYLOAD) return null
  return { kind, seq, count, width, state, tipKhz, blankKhz, crc: parseInt(fields[6], 16), size }
}
