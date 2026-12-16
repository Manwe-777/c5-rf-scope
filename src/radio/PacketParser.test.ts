// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { crc32 } from '../lib/crc32'
import { PacketParser } from './PacketParser'
import type { VideoPacket } from './types'

function packet(magic: string, length: number, fill = 7, extra?: (view: DataView, bytes: Uint8Array) => void): Uint8Array {
  const bytes = new Uint8Array(length).fill(fill)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < 4; i++) bytes[i] = magic.charCodeAt(i)
  extra?.(view, bytes)
  view.setUint32(length - 4, crc32(bytes, 0, length - 4), true)
  return bytes
}

const spectrum = (n = 256) => packet('SPC1', 32 + n, 100, (_, b) => ((b[26] = Math.log2(n)), (b[27] = 2)))
const stats = () => packet('SPS1', 40)
const sweep = () => packet('SWP1', 2080, 90, (v) => v.setUint16(26, 2048, true))
const text = (s: string) => new TextEncoder().encode(s)

function video(lines: number, width: number, fill: (i: number) => number = (i) => i & 255): Uint8Array {
  const payload = Uint8Array.from({ length: lines * (8 + width) }, (_, i) => fill(i))
  const crc = crc32(payload, 0, payload.length).toString(16).padStart(8, '0')
  const header = new TextEncoder().encode(`VFL 7 123456 ${lines} ${width} 0 ${crc} -3100 -1200 3\n`)
  const bytes = new Uint8Array(header.length + payload.length)
  bytes.set(header)
  bytes.set(payload, header.length)
  return bytes
}

function collect() {
  const seen = { spectra: 0, sweeps: 0, videos: [] as VideoPacket[], lines: [] as string[], corrupt: 0 }
  const parser = new PacketParser({
    onSpectrum: () => seen.spectra++,
    onSweep: () => seen.sweeps++,
    onVideo: (v) => seen.videos.push(v),
    onLine: (l) => seen.lines.push(l),
    onCorrupt: () => seen.corrupt++,
  })
  return { seen, parser }
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) (out.set(p, o), (o += p.length))
  return out
}

describe('PacketParser', () => {
  it('reads spectrum packets, sweeps and text replies', () => {
    const { seen, parser } = collect()
    parser.feed(concat(text('SPEC 256 2000000 256 2442\n'), spectrum(), sweep(), spectrum()))
    expect(seen).toMatchObject({ spectra: 2, sweeps: 1, lines: ['SPEC 256 2000000 256 2442'] })
  })

  it('does not let a stats frame swallow the line that follows it', () => {
    const { seen, parser } = collect()
    parser.feed(concat(spectrum(), stats(), text('SPECEND 12\n')))
    expect(seen.lines).toEqual(['SPECEND 12'])
    expect(seen.spectra).toBe(1)
  })

  it('handles packets split across arbitrary chunk boundaries', () => {
    const { seen, parser } = collect()
    const stream = concat(text('OK\n'), spectrum(512), stats(), sweep(), text('SPECEND 1\n'))
    for (let i = 0; i < stream.length; i += 37) parser.feed(stream.subarray(i, i + 37))
    expect(seen).toMatchObject({ spectra: 1, sweeps: 1, lines: ['OK', 'SPECEND 1'] })
  })

  it('drops a packet with a bad checksum and carries on', () => {
    const { seen, parser } = collect()
    const bad = spectrum()
    bad[100] ^= 0xff
    parser.feed(concat(bad, spectrum()))
    expect(seen.corrupt).toBeGreaterThan(0)
    expect(seen.spectra).toBe(1)
    expect(parser.crcFailures).toBeGreaterThan(0)
  })

  it('finds the next packet after printable payload bytes that look like a text line', () => {
    const { seen, parser } = collect()
    const junk = text('abcdefghij')
    parser.feed(concat(junk, spectrum(), text('OK\n')))
    expect(seen.spectra).toBe(1)
    expect(seen.lines).toContain('OK')
  })

  it('reads a video frame: a header line followed by its line records', () => {
    const { seen, parser } = collect()
    parser.feed(concat(text('OK VFM 20000000 2 64 0 0 1 90000 8192\n'), video(3, 64), text('END VFM 1 4 0 0 3 3 0 stop\n')))
    expect(seen.lines).toEqual(['OK VFM 20000000 2 64 0 0 1 90000 8192', 'END VFM 1 4 0 0 3 3 0 stop'])
    expect(seen.videos).toHaveLength(1)
    expect(seen.videos[0]).toMatchObject({ kind: 'luma', seq: 7, count: 3, width: 64, state: 3, tipKhz: -3100, blankKhz: -1200 })
    expect(seen.videos[0].payload).toHaveLength(3 * 72)
  })

  it('reads a video frame that arrives in pieces, with newlines and packet markers inside its records', () => {
    const { seen, parser } = collect()
    const bytes = concat(video(2, 48, (i) => (i % 9 === 0 ? 10 : 'SPC1'.charCodeAt(i % 4))), text('END VFM\n'))
    for (let i = 0; i < bytes.length; i += 7) parser.feed(bytes.subarray(i, i + 7))
    expect(seen.videos).toHaveLength(1)
    expect(seen.spectra).toBe(0)
    expect(seen.lines).toEqual(['END VFM'])
  })

  it('passes on the idle frames the board sends while it has no lock', () => {
    const { seen, parser } = collect()
    parser.feed(text('VFL 0 3558514 0 64 0 00000000 0 0 0\nVFL 1 3568345 0 64 0 00000000 0 0 0\n'))
    expect(seen.videos.map((v) => v.count)).toEqual([0, 0])
  })

  it('drops a damaged video frame and keeps reading', () => {
    const { seen, parser } = collect()
    const broken = video(2, 64)
    broken[broken.length - 5] ^= 1
    parser.feed(concat(broken, video(1, 64), text('END VFM\n')))
    expect(seen.videos.map((v) => v.count)).toEqual([1])
    expect(seen.corrupt).toBeGreaterThan(0)
    expect(seen.lines).toContain('END VFM')
  })

  it('reads colour frames as their own kind', () => {
    const { seen, parser } = collect()
    const payload = new Uint8Array(2 * 42).fill(5)
    const crc = crc32(payload, 0, payload.length).toString(16).padStart(8, '0')
    parser.feed(concat(text(`VFC 9 1000 2 34 16 ${crc} 2\n`), payload))
    expect(seen.videos[0]).toMatchObject({ kind: 'colour', count: 2, width: 34 })
  })

  it('reads packed frames, whose header gives the record size and the points per line', () => {
    const { seen, parser } = collect()
    const payload = new Uint8Array(3 * 66).fill(0x5a)
    const crc = crc32(payload, 0, payload.length).toString(16).padStart(8, '0')
    parser.feed(concat(text(`VFP 4 1000 3 66 0 ${crc} -2400 -900 7 128\n`), payload, text('END VFM\n')))
    expect(seen.videos[0]).toMatchObject({ kind: 'packed', count: 3, width: 128, record: 66, state: 7, tipKhz: -2400 })
    expect(seen.lines).toEqual(['END VFM'])
  })
})
