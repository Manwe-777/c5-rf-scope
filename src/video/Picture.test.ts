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
  return { kind: 'luma', seq: 0, count: lines.length, width, record: 8 + width, state: 3, tipKhz: 0, blankKhz: 0, payload }
}

function colour(segments: number, lines: { line: number; u: number; v: number; flags?: number }[]): VideoPacket {
  const width = 2 + 2 * segments
  const payload = new Uint8Array(lines.length * (8 + width))
  lines.forEach(({ line, u, v, flags = VLOCK }, i) => {
    const at = i * (8 + width)
    payload[at] = line & 255
    payload[at + 1] = line >> 8
    payload[at + 2] = flags
    for (let s = 0; s < segments; s++) {
      payload[at + 10 + 2 * s] = u & 255
      payload[at + 11 + 2 * s] = v & 255
    }
  })
  return { kind: 'colour', seq: 0, count: lines.length, width, record: 8 + width, state: 0, tipKhz: 0, blankKhz: 0, payload }
}

const rgbAt = (picture: Picture, row: number, x = 0) => [...picture.render().subarray((row * picture.width + x) * 4, (row * picture.width + x) * 4 + 3)]
const greyAt = (picture: Picture, row: number, x = 0) => rgbAt(picture, row, x)[0]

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

  it('stays grey until colour arrives, then tints the line it arrived for', () => {
    const picture = new Picture()
    picture.add(packet(8, [{ line: 100, level: 138 }]), 0)
    const [r, g, b] = rgbAt(picture, 154)
    expect(r).toBe(g)
    expect(g).toBe(b)
    picture.add(colour(4, [{ line: 100, u: 0, v: 60 }]), 1)
    const [red, green, blue] = rgbAt(picture, 154)
    expect(red).toBeGreaterThan(green + 60)
    expect(Math.abs(blue - 127)).toBeLessThan(3)
  })

  it('rows without their own colour take it from the coloured rows around them', () => {
    const picture = new Picture()
    picture.add(packet(8, [100, 110, 120].map((line) => ({ line, level: 138 }))), 0)
    picture.add(colour(4, [{ line: 100, u: 0, v: 60 }, { line: 120, u: 0, v: 60 }]), 1)
    const [red, green] = rgbAt(picture, 174)
    expect(red).toBeGreaterThan(green + 60)
  })

  it('leaves out colour the board marks as weak, and forgets colour that stopped arriving', () => {
    const picture = new Picture()
    picture.add(packet(8, [{ line: 100, level: 138 }]), 0)
    picture.add(colour(4, [{ line: 100, u: 0, v: 60, flags: 8 | 4 }]), 1)
    expect(new Set(rgbAt(picture, 154)).size).toBe(1)
    picture.add(colour(4, [{ line: 100, u: 0, v: 60 }]), 2)
    expect(new Set(rgbAt(picture, 154)).size).toBeGreaterThan(1)
    picture.add(packet(8, [{ line: 100, level: 138 }]), 60_000)
    expect(new Set(rgbAt(picture, 154)).size).toBe(1)
  })

  it('at high detail, a point-to-point alternation from the colour carrier is averaged out', () => {
    const picture = new Picture()
    const dots = packet(128, [{ line: 100, level: 0 }])
    for (let x = 0; x < 128; x++) dots.payload[8 + x] = x % 2 ? 160 : 116
    picture.add(dots, 0)
    expect(Math.abs(greyAt(picture, 154, 40) - greyAt(picture, 154, 41))).toBeLessThan(2)
  })

  it('reads packed lines: four bits a point, the line number in the record, the standard from the frame', () => {
    const picture = new Picture()
    const payload = Uint8Array.from([22, 0x04, 0xf0, 0x0f, 261 & 255, 0x04 | (261 >> 8), 0, 0])
    picture.add({ kind: 'packed', seq: 0, count: 2, width: 4, record: 4, state: 7, tipKhz: 0, blankKhz: 0, payload }, 0)
    expect(picture.rows).toBe(480)
    expect([0, 1, 2, 3].map((x) => greyAt(picture, 0, x))).toEqual([0, 255, 255, 0])
  })

  const packedLine = (line: number, byte: number): VideoPacket => ({
    kind: 'packed', seq: 0, count: 1, width: 4, record: 4, state: 7, tipKhz: 0, blankKhz: 0,
    payload: Uint8Array.from([line & 255, line >> 8, byte, byte]),
  })

  it('a packed field arriving in pieces is shown whole, once its last line is in', () => {
    const picture = new Picture()
    picture.add(packedLine(22, 0xff), 0)
    picture.add(packedLine(100, 0xff), 10)
    expect(picture.lines).toBe(0)
    picture.add(packedLine(261, 0xff), 20)
    expect(greyAt(picture, 0, 0)).toBe(255)
    expect(greyAt(picture, 156, 0)).toBe(255)
  })

  it('a packed field that lost its end is shown when the next field starts', () => {
    const picture = new Picture()
    picture.add(packedLine(22, 0xff), 0)
    picture.add(packedLine(200, 0xff), 10)
    picture.add(packedLine(30, 0xff), 40)
    expect(greyAt(picture, 0, 0)).toBe(255)
    expect(greyAt(picture, 356, 0)).toBe(255)
    expect(picture.lines).toBe(2)
  })
})
