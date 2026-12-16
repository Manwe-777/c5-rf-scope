// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { VIDEO_CENTRE_FRAMES } from '../lib/constants'
import { videoCentreKhz } from '../lib/videoCentreKhz'
import type { VideoPacket } from './types'
import { VideoCentring } from './VideoCentring'

const frame = (tipKhz: number, blankKhz: number, state = 3, count = 12): VideoPacket => ({
  kind: 'luma', seq: 0, count, width: 64, record: 72, state, tipKhz, blankKhz, payload: new Uint8Array(0),
})

function feed(centring: VideoCentring, packet: VideoPacket, frames = VIDEO_CENTRE_FRAMES): boolean {
  let moved = false
  for (let i = 0; i < frames; i++) moved = centring.observe(packet) || moved
  return moved
}

describe('video centring', () => {
  it('finds the middle of the swing from the sync tip and blanking levels', () => {
    // Measured on a real transmitter: tip -645 kHz, blanking +882 kHz with the receiver 2 MHz below the channel.
    expect(videoCentreKhz(-645, 882)).toBeCloseTo(2027, 0)
    expect(videoCentreKhz(-2670, -1143)).toBeCloseTo(0, -1)
  })

  it('moves the receiver by whole MHz onto a signal that sits off centre', () => {
    const centring = new VideoCentring()
    expect(feed(centring, frame(-645, 882))).toBe(true)
    expect(centring.shift).toBe(2_000_000)
  })

  it('leaves a centred signal alone', () => {
    const centring = new VideoCentring()
    expect(feed(centring, frame(-2500, -1000), 200)).toBe(false)
    expect(centring.shift).toBe(0)
  })

  it('does not act on frames without lock or without lines', () => {
    const centring = new VideoCentring()
    expect(feed(centring, frame(-645, 882, 0), 200)).toBe(false)
    expect(feed(centring, frame(-645, 882, 3, 0), 200)).toBe(false)
  })

  it('ignores a few stray readings among good ones', () => {
    const centring = new VideoCentring()
    for (let i = 0; i < VIDEO_CENTRE_FRAMES; i++) centring.observe(i % 8 ? frame(-2500, -1000) : frame(4000, -4000))
    expect(centring.shift).toBe(0)
  })

  it('stops chasing after a few moves and starts fresh on a new channel', () => {
    const centring = new VideoCentring()
    let moves = 0
    for (let i = 0; i < 10; i++) if (feed(centring, frame(1000, 2500))) moves++
    expect(moves).toBeLessThanOrEqual(4)
    expect(Math.abs(centring.shift)).toBeLessThanOrEqual(5_000_000)
    centring.reset()
    expect(centring.shift).toBe(0)
    expect(feed(centring, frame(-645, 882))).toBe(true)
  })
})
