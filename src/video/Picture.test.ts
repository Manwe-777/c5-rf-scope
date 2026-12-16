// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import type { VideoPacket } from '../radio/types'
import { Picture } from './Picture'

const VLOCK = 8
const NTSC = 32

function packet(width: number, lines: { line: number; level: number; flags?: number }[]): VideoPacket {
  const payload = new Uint8Array(lines.length * (8 + width))
  lines.forEach(({ line, level, flags = VLOCK }, i) => {
    const at = i * (8 + width)
    payload[at] = line & 255
    payload[at + 1] = line >> 8
    payload[at + 2] = flags
    payload.fill(level, at + 8, at + 8 + width)
  })
  return { kind: 'luma', seq: 0, count: lines.length, width, state: 3, tipKhz: 0, blankKhz: 0, payload }
}

const greyAt = (picture: Picture, row: number, x = 0) => picture.pixels[(row * picture.width + x) * 4]

describe('Picture', () => {
  it('puts the first PAL field on even rows and the second on odd rows', () => {
    const picture = new Picture()
    picture.add(packet(4, [{ line: 23, level: 213 }]), 0)
    picture.add(packet(4, [{ line: 336, level: 64 }]), 1)
    expect([picture.width, picture.rows]).toEqual([4, 576])
    expect(greyAt(picture, 0)).toBe(255)
    expect(greyAt(picture, 1)).toBe(0)
  })

  it('shows black for blanking and for the sync tip, white for peak white', () => {
    const picture = new Picture()
    picture.add(packet(2, [{ line: 30, level: 0 }, { line: 31, level: 255 }, { line: 32, level: 138 }]), 0)
    expect(greyAt(picture, 14)).toBe(0)
    expect(greyAt(picture, 16)).toBe(255)
    expect(greyAt(picture, 18)).toBeGreaterThan(120)
    expect(greyAt(picture, 18)).toBeLessThan(135)
  })

  it('leaves out lines without vertical lock and lines outside the picture', () => {
    const picture = new Picture()
    picture.add(packet(4, [{ line: 100, level: 213, flags: 0 }]), 0)
    expect(picture.empty).toBe(true)
    picture.add(packet(4, [{ line: 5, level: 213 }, { line: 320, level: 213 }, { line: 100, level: 213 }]), 0)
    expect(picture.lines).toBe(1)
  })

  it('a camera sending one field only still fills every row', () => {
    const picture = new Picture()
    picture.add(packet(4, [{ line: 23, level: 213 }]), 1000)
    expect(greyAt(picture, 1)).toBe(255)
  })

  it('a line does not overwrite the other field while that field is still arriving', () => {
    const picture = new Picture()
    picture.add(packet(4, [{ line: 336, level: 64 }]), 1000)
    picture.add(packet(4, [{ line: 23, level: 213 }]), 1020)
    expect(greyAt(picture, 1)).toBe(0)
    picture.add(packet(4, [{ line: 23, level: 213 }]), 2000)
    expect(greyAt(picture, 1)).toBe(255)
  })

  it('switches to 480 rows for NTSC and starts the picture over', () => {
    const picture = new Picture()
    picture.add(packet(4, [{ line: 23, level: 213 }]), 0)
    picture.add(packet(4, [{ line: 22, level: 213, flags: VLOCK | NTSC }]), 1)
    expect(picture.rows).toBe(480)
    expect(greyAt(picture, 0)).toBe(255)
    expect(greyAt(picture, 2)).toBe(0)
  })

  it('starts over when the line width changes', () => {
    const picture = new Picture()
    picture.add(packet(4, [{ line: 23, level: 213 }]), 0)
    picture.add(packet(8, [{ line: 24, level: 213 }]), 1)
    expect(picture.width).toBe(8)
    expect(greyAt(picture, 0)).toBe(0)
  })

  it('with smoothing, a new line is blended with the row it replaces, unless that row is stale', () => {
    const picture = new Picture()
    picture.smooth = true
    picture.add(packet(4, [{ line: 23, level: 64 }]), 1000)
    picture.add(packet(4, [{ line: 23, level: 213 }]), 1040)
    expect(greyAt(picture, 0)).toBeGreaterThan(100)
    expect(greyAt(picture, 0)).toBeLessThan(155)
    picture.add(packet(4, [{ line: 23, level: 64 }]), 5000)
    expect(greyAt(picture, 0)).toBe(0)
  })
})
