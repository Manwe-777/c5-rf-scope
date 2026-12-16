// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_CENTRE_FRAMES, VIDEO_CENTRE_MAX_HZ, VIDEO_CENTRE_MAX_MOVES, VIDEO_CENTRE_TOLERANCE_KHZ } from '../lib/constants'
import { clamp } from '../lib/clamp'
import { median } from '../lib/median'
import { videoCentreKhz } from '../lib/videoCentreKhz'
import type { VideoPacket } from './types'

/**
 * Keeps the transmitter's swing in the middle of the demodulator's window. Off centre, the brightest parts of
 * the picture pass the window's edge and come out black.
 */
export class VideoCentring {
  /** How far the receiver is moved from the channel frequency, in Hz. */
  shift = 0
  private samples: number[] = []
  private moves = 0

  /** A new channel starts in the middle again. */
  reset(): void {
    this.shift = this.moves = 0
    this.samples = []
  }

  /** The receiver was retuned: what was measured before no longer applies. */
  retuned(): void {
    this.samples = []
  }

  /** Takes a luminance frame; returns true when the receiver should be retuned to the new shift. */
  observe(packet: VideoPacket): boolean {
    if (packet.kind === 'colour' || !(packet.state & 1) || !packet.count || this.moves >= VIDEO_CENTRE_MAX_MOVES) return false
    this.samples.push(videoCentreKhz(packet.tipKhz, packet.blankKhz))
    if (this.samples.length < VIDEO_CENTRE_FRAMES) return false
    const off = median(this.samples)
    this.samples = []
    if (Math.abs(off) < VIDEO_CENTRE_TOLERANCE_KHZ) return false
    // The board tunes whole MHz.
    const shift = clamp(this.shift + Math.round(off / 1000) * 1e6, -VIDEO_CENTRE_MAX_HZ, VIDEO_CENTRE_MAX_HZ)
    if (shift === this.shift) return false
    this.shift = shift
    this.moves++
    return true
  }
}
