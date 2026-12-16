// SPDX-License-Identifier: GPL-3.0-or-later
import type { VideoPacket } from '../radio/types'
import { Picture } from './Picture'

/** Video frames arrive hundreds of times a second, so they bypass React state: the canvas reads the picture here. */
class VideoBus {
  readonly picture = new Picture()
  /** Lock state of the newest frame: bit 0 line lock, bit 1 vertical lock, bit 2 NTSC. */
  state = 0
  tipKhz = 0
  blankKhz = 0

  publish(packet: VideoPacket, now: number): void {
    if (packet.kind === 'colour') return this.picture.add(packet, now)
    this.state = packet.state
    this.tipKhz = packet.tipKhz
    this.blankKhz = packet.blankKhz
    this.picture.add(packet, now)
  }

  clear(): void {
    this.picture.clear()
    this.state = this.tipKhz = this.blankKhz = 0
  }
}

export const videoBus = new VideoBus()
