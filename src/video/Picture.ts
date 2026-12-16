// SPDX-License-Identifier: GPL-3.0-or-later
import { clamp } from '../lib/clamp'
import { VIDEO_COLOUR_STALE_MS, VIDEO_DOT_FILTER_ABOVE, VIDEO_DOT_FILTER_UP_TO, VIDEO_FIELD_STALE_MS, VIDEO_NOMINAL_BURST, VIDEO_SMOOTH_KEEP } from '../lib/constants'
import { greyOfLevel } from '../lib/greyOfLevel'
import { rowOfLine } from '../lib/rowOfLine'
import { VIDEO_RECORD_HEADER } from '../radio/parseVideoHeader'
import type { VideoPacket } from '../radio/types'
import { paintColour } from './paintColour'
import { unpackLevels } from './unpackLevels'
import { spreadChroma } from './spreadChroma'

const LUMA_VLOCK = 8
const LUMA_NTSC = 32
const COLOUR_WEAK = 4
const COLOUR_VLOCK = 8
/** Bytes of a colour record before its U/V pairs: the shared 8-byte header, then burst and reference phase. */
const COLOUR_HEADER = VIDEO_RECORD_HEADER + 2
const GREY = Uint8Array.from({ length: 256 }, (_, level) => greyOfLevel(level))

/**
 * The picture being received. Luminance lines and the coarser, rarer colour lines land on their rows as they
 * arrive, in any order and with gaps; `render` turns what is there into RGBA.
 */
export class Picture {
  width = 0
  rows = 0
  ntsc = false
  /** Blend each new line with what its row showed before. */
  smooth = false
  /** Lines placed so far. */
  lines = 0
  /** Bumped whenever the picture changed, so a view knows to draw again. */
  changes = 0
  /** Colour values across one line; 0 until colour arrives. */
  segments = 0
  private luma = new Float32Array(0)
  private seenAt = new Float64Array(0)
  private chromaU = new Float32Array(0)
  private chromaV = new Float32Array(0)
  private chromaAt = new Float64Array(0)
  private rgba = new Uint8ClampedArray(0)
  private latest = 0
  /** Running burst amplitude: transmitters send colour stronger or weaker than nominal, in step with the burst. */
  private burst = VIDEO_NOMINAL_BURST

  get empty(): boolean {
    return this.lines === 0
  }

  clear(): void {
    this.width = this.rows = this.lines = this.segments = 0
    this.luma = new Float32Array(0)
    this.changes++
  }

  add(packet: VideoPacket, now: number): void {
    this.latest = now
    if (packet.kind === 'colour') this.addColour(packet, now)
    else this.addLuma(packet, now)
  }

  /** RGBA, `width` by `rows`. Rows without fresh colour take it from the coloured rows around them. */
  render(now = this.latest): Uint8ClampedArray {
    const { width, rows, segments } = this
    if (this.rgba.length !== width * rows * 4) this.rgba = new Uint8ClampedArray(width * rows * 4)
    const chroma = segments ? spreadChroma(this.chromaU, this.chromaV, this.chromaAt, rows, segments, now - VIDEO_COLOUR_STALE_MS) : null
    paintColour(this.rgba, this.luma, width, rows, chroma, segments, clamp(VIDEO_NOMINAL_BURST / this.burst, 0.25, 2))
    return this.rgba
  }

  /** Lines without vertical lock have no known row and are left out. */
  private addLuma(packet: VideoPacket, now: number): void {
    const { payload, width, record } = packet
    const packed = packet.kind === 'packed'
    for (let i = 0; i < packet.count; i++) {
      const at = i * record
      const head = payload[at] | (payload[at + 1] << 8)
      // Packed records are only sent with vertical lock; the standard is in the frame's state.
      const flags = packed ? LUMA_VLOCK | (packet.state & 4 ? LUMA_NTSC : 0) : payload[at + 2]
      if (!(flags & LUMA_VLOCK)) continue
      this.fit(width, !!(flags & LUMA_NTSC))
      const row = rowOfLine(packed ? head & 0x3ff : head, this.ntsc)
      if (row < 0) continue
      const levels = packed ? unpackLevels(payload, at + 2, width) : payload.subarray(at + VIDEO_RECORD_HEADER, at + record)
      // A row that went stale shows the new line as it is: there is nothing current to blend with.
      this.place(row, levels, this.smooth && now - this.seenAt[row] <= VIDEO_FIELD_STALE_MS ? VIDEO_SMOOTH_KEEP : 0)
      this.seenAt[row] = now
      this.lines++
      this.changes++
      // A camera that sends one field only (or a field lost to the link) would leave every other row black.
      const pair = row ^ 1
      if (now - this.seenAt[pair] > VIDEO_FIELD_STALE_MS) this.place(pair, levels, 0)
    }
  }

  /** Colour records carry U/V pairs in luminance steps (149 from black to white), already rotated to the burst. */
  private addColour(packet: VideoPacket, now: number): void {
    const segments = (packet.width - 2) >> 1
    if (!this.rows || segments < 1) return
    if (this.segments !== segments) {
      this.segments = segments
      this.chromaU = new Float32Array(this.rows * segments)
      this.chromaV = new Float32Array(this.rows * segments)
      this.chromaAt = new Float64Array(this.rows).fill(-Infinity)
    }
    const { payload } = packet
    const record = VIDEO_RECORD_HEADER + packet.width
    const view = new Int8Array(payload.buffer, payload.byteOffset, payload.byteLength)
    for (let i = 0; i < packet.count; i++) {
      const at = i * record
      const flags = payload[at + 2]
      if (!(flags & COLOUR_VLOCK) || flags & COLOUR_WEAK) continue
      const row = rowOfLine(payload[at] | (payload[at + 1] << 8), this.ntsc)
      if (row < 0) continue
      this.burst += (payload[at + 3] - this.burst) / 64
      // Colour of a row is averaged over its repeats while they keep coming.
      const keep = now - this.chromaAt[row] <= VIDEO_COLOUR_STALE_MS ? VIDEO_SMOOTH_KEEP : 0
      for (let s = 0; s < segments; s++) {
        const o = row * segments + s
        this.chromaU[o] = ((view[at + COLOUR_HEADER + 2 * s] * 255) / 149) * (1 - keep) + this.chromaU[o] * keep
        this.chromaV[o] = ((view[at + COLOUR_HEADER + 2 * s + 1] * 255) / 149) * (1 - keep) + this.chromaV[o] * keep
      }
      this.chromaAt[row] = now
      this.changes++
    }
  }

  private fit(width: number, ntsc: boolean): void {
    if (this.width === width && this.ntsc === ntsc && this.rows) return
    this.width = width
    this.ntsc = ntsc
    this.rows = ntsc ? 480 : 576
    this.luma = new Float32Array(width * this.rows)
    this.seenAt = new Float64Array(this.rows).fill(-Infinity)
    this.segments = 0
    this.burst = VIDEO_NOMINAL_BURST
  }

  private place(row: number, levels: Uint8Array, keep: number): void {
    const o = row * this.width
    const last = levels.length - 1
    const dots = levels.length > VIDEO_DOT_FILTER_ABOVE && levels.length <= VIDEO_DOT_FILTER_UP_TO
    for (let x = 0; x <= last; x++) {
      // The leaked colour carrier alternates from point to point; a 1-2-1 average across three points removes it.
      const grey = dots ? (GREY[levels[Math.max(x - 1, 0)]] + 2 * GREY[levels[x]] + GREY[levels[Math.min(x + 1, last)]]) / 4 : GREY[levels[x]]
      this.luma[o + x] = grey * (1 - keep) + this.luma[o + x] * keep
    }
  }
}
