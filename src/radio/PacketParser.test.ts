// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { crc32 } from '../lib/crc32'
import { PacketParser } from './PacketParser'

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

function collect() {
  const seen = { spectra: 0, sweeps: 0, lines: [] as string[], corrupt: 0 }
  const parser = new PacketParser({
    onSpectrum: () => seen.spectra++,
    onSweep: () => seen.sweeps++,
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
})
