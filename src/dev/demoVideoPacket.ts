// SPDX-License-Identifier: GPL-3.0-or-later
import { rowOfLine } from '../lib/rowOfLine'
import { VIDEO_RECORD_HEADER } from '../radio/parseVideoHeader'
import type { VideoPacket } from '../radio/types'

const LINES_PER_SECOND = 15_625
const BARS = [213, 196, 168, 151, 126, 108, 81, 64]
// ?rate=1250 keeps that many lines a second, as a slow serial link would.
const rate = Number(new URLSearchParams(location.search).get('rate')) || LINES_PER_SECOND

let line = 1
let last = 0
let owed = 0
let budget = 0

function level(row: number, u: number, t: number): number {
  const sweep = (t / 3) % 1
  if (Math.abs(u - sweep) < 0.02) return 213
  if (Math.hypot(u - 0.5, (row / 576 - 0.5) * 0.75) < 0.12) return 64 + 149 * (0.5 + 0.5 * Math.sin(t * 4))
  return row < 384 ? BARS[Math.min(7, Math.floor(u * 8))] : 64 + 149 * u
}

/** Dev only: the PAL lines a transmitter would have sent since the last call, as one luminance frame. */
export function demoVideoPacket(width: number, now: number): VideoPacket {
  owed += last ? Math.min(0.1, (now - last) / 1000) * LINES_PER_SECOND : 0
  last = now
  const record = VIDEO_RECORD_HEADER + width
  const payload = new Uint8Array(Math.floor(owed) * record)
  let count = 0
  for (; owed >= 1; owed--, line = (line % 625) + 1) {
    const row = rowOfLine(line, false)
    if (row < 0) continue
    budget += rate / LINES_PER_SECOND
    if (budget < 1) continue
    budget--
    const at = count++ * record
    payload[at] = line & 255
    payload[at + 1] = line >> 8
    payload[at + 2] = 1 | 8 | (line > 312 ? 2 : 0)
    for (let x = 0; x < width; x++) payload[at + VIDEO_RECORD_HEADER + x] = level(row, (x + 0.5) / width, now / 1000) + (Math.random() - 0.5) * 6
  }
  return { kind: 'luma', seq: 0, count, width, record, state: 3, tipKhz: -3000, blankKhz: -1200, payload: payload.subarray(0, count * record) }
}
