// SPDX-License-Identifier: GPL-3.0-or-later
import { crc32 } from '../lib/crc32'
import { parseVideoHeader } from './parseVideoHeader'
import type { VideoPacket } from './types'

export interface ParserHandlers {
  onSpectrum(packet: Uint8Array): void
  onSweep(packet: Uint8Array): void
  onVideo(packet: VideoPacket): void
  onLine(line: string): void
  onCorrupt(): void
}

const enum Kind {
  None,
  Spectrum, // SPC1: one fixed view FFT
  Sweep, // SWP1: one sweep panorama
  Stats, // SPS1: statistics frame, ignored
}

const MARKERS = ['SPC1', 'SWP1', 'SPS1']

// Splits the board's byte stream into CRC-checked binary packets, video frames and text reply lines.
export class PacketParser {
  crcFailures = 0
  private buf = new Uint8Array(1 << 16)
  private n = 0

  constructor(private readonly handlers: ParserHandlers) {}

  reset(): void {
    this.n = 0
  }

  feed(chunk: Uint8Array): void {
    if (this.n + chunk.length > this.buf.length) {
      const bigger = new Uint8Array(Math.max(this.buf.length * 2, this.n + chunk.length))
      bigger.set(this.buf.subarray(0, this.n))
      this.buf = bigger
    }
    this.buf.set(chunk, this.n)
    this.n += chunk.length
    this.parse()
  }

  private kindAt(i: number): Kind {
    const b = this.buf
    if (b[i] !== 0x53 || b[i + 3] !== 0x31) return Kind.None
    if (b[i + 1] === 0x50 && b[i + 2] === 0x43) return Kind.Spectrum
    if (b[i + 1] === 0x57 && b[i + 2] === 0x50) return Kind.Sweep
    return b[i + 1] === 0x50 && b[i + 2] === 0x53 ? Kind.Stats : Kind.None
  }

  private findMarker(from: number, to: number): number {
    for (let i = from; i + 3 < to; i++) if (this.kindAt(i) !== Kind.None) return i
    return -1
  }

  private isMarkerPrefix(offset: number, length: number): boolean {
    return MARKERS.some((marker) => {
      for (let i = 0; i < length; i++) if (this.buf[offset + i] !== marker.charCodeAt(i)) return false
      return true
    })
  }

  private packetLength(kind: Kind, offset: number, view: DataView): number {
    const b = this.buf
    if (kind === Kind.Stats) return 40
    if (kind === Kind.Sweep) return view.getUint16(offset + 26, true) === 2048 ? 2080 : 0
    return b[offset + 26] >= 8 && b[offset + 26] <= 11 ? 32 + (1 << b[offset + 26]) : 0
  }

  private parse(): void {
    const b = this.buf
    const n = this.n
    const view = new DataView(b.buffer)
    let o = 0
    while (o < n) {
      const left = n - o
      if (b[o] === 0x53) {
        if (left < 4 && this.isMarkerPrefix(o, left)) break
        const kind = left < 4 ? Kind.None : this.kindAt(o)
        if (kind !== Kind.None) {
          if (left < 28) break
          const length = this.packetLength(kind, o, view)
          if (!length) {
            o++
            continue
          }
          if (left < length) break
          if (crc32(b, o, o + length - 4) !== view.getUint32(o + length - 4, true)) {
            o++
            this.crcFailures++
            this.handlers.onCorrupt()
            continue
          }
          if (kind === Kind.Spectrum) this.handlers.onSpectrum(b.slice(o, o + length))
          else if (kind === Kind.Sweep) this.handlers.onSweep(b.slice(o, o + length))
          o += length
          continue
        }
      }
      if (b[o] >= 32 && b[o] < 127) {
        const newline = b.subarray(o, n).indexOf(10)
        const end = newline < 0 ? n : o + newline
        // A text line never contains a packet marker; if one is inside, this was payload debris.
        const marker = this.findMarker(o, end)
        if (marker >= 0) {
          o = marker
          continue
        }
        if (newline < 0) {
          if (left < 512) break
          o++
          continue
        }
        if (newline < 512) {
          const line = String.fromCharCode(...b.subarray(o, end)).replace(/\r/g, '')
          // A video frame is a text header line followed by its binary line records.
          const video = b[o] === 0x56 && b[o + 1] === 0x46 ? parseVideoHeader(line) : null
          if (video) {
            const start = end + 1
            if (n - start < video.size) break
            const { crc, size, ...packet } = video
            if (crc32(b, start, start + size) === crc) {
              this.handlers.onVideo({ ...packet, payload: b.slice(start, start + size) })
              o = start + size
              continue
            }
            this.crcFailures++
            this.handlers.onCorrupt()
            // Damage inside the records leaves the next header right behind them: skip the records too, so
            // their bytes are not read as text that swallows that header.
            const next = b[start + size]
            if (start + size === n || (next >= 32 && next < 127)) {
              o = start + size
              continue
            }
          } else this.handlers.onLine(line)
        }
        o += newline + 1
        continue
      }
      o++
    }
    if (o) {
      b.copyWithin(0, o, n)
      this.n = n - o
    }
  }
}
