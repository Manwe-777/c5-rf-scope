// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_FIELD_STALE_MS, VIDEO_SMOOTH_KEEP } from '../lib/constants'
import { greyOfLevel } from '../lib/greyOfLevel'
import { rowOfLine } from '../lib/rowOfLine'
import { VIDEO_RECORD_HEADER } from '../radio/parseVideoHeader'
import type { VideoPacket } from '../radio/types'

const FLAG_VLOCK = 8
const FLAG_NTSC = 32
const GREY = Uint8Array.from({ length: 256 }, (_, level) => greyOfLevel(level))

/** The picture being received: line records land on their rows as they arrive, in any order and with gaps. */
export class Picture {
  width = 0
  rows = 0
  ntsc = false
  /** RGBA, `width` by `rows`. */
  pixels = new Uint8ClampedArray(0)
  /** Blend each new line with what its row showed before. */
  smooth = false
  /** Lines placed so far. */
  lines = 0
  private seenAt = new Float64Array(0)

  get empty(): boolean {
    return this.lines === 0
  }

  clear(): void {
    this.width = this.rows = this.lines = 0
    this.pixels = new Uint8ClampedArray(0)
    this.seenAt = new Float64Array(0)
  }

  /** Places the lines of a luminance frame. Lines without vertical lock have no known row and are left out. */
  add(packet: VideoPacket, now: number): void {
    if (packet.kind !== 'luma') return
    const { payload, width } = packet
    const record = VIDEO_RECORD_HEADER + width
    for (let i = 0; i < packet.count; i++) {
      const at = i * record
      const flags = payload[at + 2]
      if (!(flags & FLAG_VLOCK)) continue
      this.fit(width, !!(flags & FLAG_NTSC))
      const row = rowOfLine(payload[at] | (payload[at + 1] << 8), this.ntsc)
      if (row < 0) continue
      const levels = payload.subarray(at + VIDEO_RECORD_HEADER, at + record)
      // A row that went stale shows the new line as it is: there is nothing current to blend with.
      this.paint(row, levels, this.smooth && now - this.seenAt[row] <= VIDEO_FIELD_STALE_MS ? VIDEO_SMOOTH_KEEP : 0)
      this.seenAt[row] = now
      this.lines++
      // A camera that sends one field only (or a field lost to the link) would leave every other row black.
      const pair = row ^ 1
      if (now - this.seenAt[pair] > VIDEO_FIELD_STALE_MS) this.paint(pair, levels, 0)
    }
  }

  private fit(width: number, ntsc: boolean): void {
    if (this.width === width && this.ntsc === ntsc && this.rows) return
    this.width = width
    this.ntsc = ntsc
    this.rows = ntsc ? 480 : 576
    this.pixels = new Uint8ClampedArray(width * this.rows * 4)
    for (let i = 3; i < this.pixels.length; i += 4) this.pixels[i] = 255
    this.seenAt = new Float64Array(this.rows).fill(-Infinity)
  }

  private paint(row: number, levels: Uint8Array, keep: number): void {
    let o = row * this.width * 4
    for (let x = 0; x < levels.length; x++, o += 4) {
      const grey = GREY[levels[x]] * (1 - keep) + this.pixels[o] * keep
      this.pixels[o] = this.pixels[o + 1] = this.pixels[o + 2] = grey
    }
  }
}
